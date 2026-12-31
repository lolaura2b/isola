import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { travelPoints } from "./direction-arrows.ts";
import { unproject } from "./geo.ts";
import { FriendSegmentTracker, locateMemberOnDomain } from "./live-friends.ts";
import { LiveSegmentTracker } from "./live-segment.ts";
import { projectLiveSegment } from "./map-matcher.ts";
import { effectiveSpeedMps, matchHere, resort, type Segment } from "./network.ts";
import type { SessionMember } from "./sessions-types.ts";

function find(kind: string, name: string): Segment {
  const seg = resort.segments.find((s) => s.kind === kind && s.name === name);
  assert.ok(seg, name);
  return seg;
}

const lift = find("lift", "Combe Grosse");
const sierra = find("piste", "Sierra");

function at(seg: Segment, along: number, offset = 0) {
  const pts = travelPoints(seg);
  let remaining = along;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (remaining <= len || i === pts.length - 1) {
      const t = len > 0 ? remaining / len : 0;
      const ux = len > 0 ? (b.x - a.x) / len : 0;
      const uy = len > 0 ? (b.y - a.y) / len : 0;
      return {
        x: a.x + (b.x - a.x) * t - uy * offset,
        y: a.y + (b.y - a.y) * t + ux * offset,
        ele: a.ele + (b.ele - a.ele) * Math.max(0, Math.min(1, t)),
      };
    }
    remaining -= len;
  }
  throw new Error("empty segment");
}

function lengthOf(seg: Segment): number {
  const p = at(seg, 0);
  return projectLiveSegment(seg.id, p.x, p.y)!.lengthM;
}

function crossing() {
  let best = { x: 0, y: 0, dist: Infinity };
  const length = lengthOf(lift);
  for (let d = 100; d < length - 100; d += 1) {
    const pt = at(lift, d);
    const h = projectLiveSegment(sierra.id, pt.x, pt.y)!;
    if (h.dist < best.dist) best = { x: pt.x, y: pt.y, dist: h.dist };
  }
  return best;
}

class Sim {
  tracker = new LiveSegmentTracker();
  t = 1_800_000_000_000;

  feed(p: { x: number; y: number; ele?: number }, speed: number | null, dt = 1, accuracy = 8) {
    this.t += dt * 1000;
    const ll = unproject(p.x, p.y);
    return this.tracker.update({ ...ll, t: this.t, speed, accuracy, ele: p.ele ?? null });
  }
}

function member(
  p: { x: number; y: number },
  t: number,
  speed: number,
  reported: Segment | null = null,
): SessionMember {
  return {
    id: "choup",
    name: "Choup",
    colorIndex: 0,
    role: "member",
    ...unproject(p.x, p.y),
    speed,
    heading: null,
    accuracy: 8,
    segName: reported?.name ?? null,
    segKind: reported?.kind ?? null,
    gpsActive: true,
    lastFixAt: new Date(t).toISOString(),
    lastSeenAt: new Date(t).toISOString(),
  };
}

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

describe("live current segment", () => {
  it("keeps a stationary skier on Sierra under the Combe Grosse chairlift", () => {
    const sim = new Sim();
    const c = crossing();
    const onSierra = projectLiveSegment(sierra.id, c.x, c.y)!;
    for (let d = onSierra.along - 60; d < onSierra.along; d += 6) {
      assert.equal(sim.feed(at(sierra, d), 6)?.name, "Sierra");
    }
    const ll = unproject(c.x, c.y);
    // The former nearest-line matching reported the lift here.
    assert.equal(matchHere(ll.lon, ll.lat, { speedMps: 0 })?.kind, "lift");
    for (let i = 0; i < 60; i++) {
      assert.equal(sim.feed(c, 0)?.name, "Sierra");
    }
  });

  it("starts on the piste when the first fix is stationary under a lift", () => {
    const sim = new Sim();
    assert.equal(sim.feed(crossing(), 0)?.name, "Sierra");
  });

  it("detects boarding at the bottom within 20 seconds on every lift", () => {
    for (const l of resort.segments.filter((s) => s.kind === "lift")) {
      const sim = new Sim();
      const speed = effectiveSpeedMps(l);
      for (let i = 0; i < 5; i++) {
        assert.notEqual(sim.feed(at(l, 0), 0)?.kind, "lift", l.name + " waiting");
      }
      let detected = -1;
      for (let sec = 1; sec <= 20; sec++) {
        const m = sim.feed(at(l, sec * speed), speed);
        if (m?.segId === l.id) {
          detected = sec;
          break;
        }
      }
      const limit = 20;
      assert.ok(detected > 0 && detected <= limit, [l.name, "detected after", detected].join(" "));
    }
  });

  it("remains on the lift if it stops midway and switches to a piste at the top", () => {
    const sim = new Sim();
    const length = lengthOf(lift);
    sim.feed(at(lift, 0), 0);
    let d = 0;
    for (; d < 500; d += 5) sim.feed(at(lift, d), 5);
    assert.equal(sim.tracker.segId, lift.id);
    for (let i = 0; i < 20; i++) {
      assert.equal(sim.feed(at(lift, d), 0)?.segId, lift.id);
    }
    for (; d <= length + 10; d += 5) sim.feed(at(lift, Math.min(d, length)), 5);

    let last = sim.feed(at(sierra, 5), 3);
    for (let s = 10; s <= 60; s += 5) last = sim.feed(at(sierra, s), 5);
    assert.equal(last?.kind, "piste");
    assert.equal(last?.name, "Sierra");
  });

  it("gets off every lift and reaches the piste at the top", () => {
    for (const l of resort.segments.filter(
      (s) => s.kind === "lift" && s.aerialway !== "magic_carpet",
    )) {
      const sim = new Sim();
      const length = lengthOf(l);
      const speed = effectiveSpeedMps(l);
      for (let d = 0; d <= length; d += speed) sim.feed(at(l, d), speed);
      const m = sim.feed(at(l, length), 0);
      assert.notEqual(m?.segId, l.id, l.name);
    }
  });

  it("switches to the next piste as the rider leaves the lift before its exact end", () => {
    const sim = new Sim();
    const length = lengthOf(lift);
    for (let d = 0; d <= length - 25; d += 5) sim.feed(at(lift, d), 5);
    assert.equal(sim.tracker.segId, lift.id);
    let m = sim.feed(at(sierra, 10), 3);
    for (let s = 15; s <= 35; s += 5) m = sim.feed(at(sierra, s), 5);
    assert.equal(m?.kind, "piste");
    assert.equal(m?.name, "Sierra");
  });

  it("ignores 10–15 m GPS jitter under the lift", () => {
    const c = crossing();
    for (const reported of [0, null, 2.5]) {
      for (let seed = 1; seed <= 8; seed++) {
        const sim = new Sim();
        const rnd = random(seed);
        const h = projectLiveSegment(sierra.id, c.x, c.y)!;
        for (let d = h.along - 60; d <= h.along; d += 6) sim.feed(at(sierra, d), 6);
        for (let i = 0; i < 90; i++) {
          const angle = rnd() * Math.PI * 2;
          const radius = 10 + rnd() * 5;
          const m = sim.feed(
            { x: c.x + Math.cos(angle) * radius, y: c.y + Math.sin(angle) * radius },
            reported,
            1,
            15,
          );
          assert.equal(m?.name, "Sierra", [seed, reported, i].join(","));
        }
      }
    }
  });

  it("does not mistake jitter while waiting at the bottom station for boarding", () => {
    for (const reported of [0, null]) {
      const sim = new Sim();
      const rnd = random(42);
      const b = at(lift, 0);
      let falseLifts = 0;
      sim.feed(b, 0);
      for (let i = 0; i < 120; i++) {
        const angle = rnd() * Math.PI * 2;
        const radius = 10 + rnd() * 5;
        const m = sim.feed(
          { x: b.x + Math.cos(angle) * radius, y: b.y + Math.sin(angle) * radius },
          reported,
          1,
          15,
        );
        if (m?.kind === "lift") falseLifts++;
      }
      assert.equal(falseLifts, 0, "reported speed " + reported);
    }
  });

  it("does not report a lift while skiing across beneath it", () => {
    const sim = new Sim();
    const c = crossing();
    const h = projectLiveSegment(sierra.id, c.x, c.y)!;
    for (let d = h.along - 100; d <= h.along + 100; d += 3) {
      assert.notEqual(sim.feed(at(sierra, d), 3)?.kind, "lift");
    }
  });

  it("detects boarding with sparse background fixes", () => {
    const sim = new Sim();
    sim.feed(at(lift, 0), 0, 5);
    let detected = false;
    for (let d = 25; d <= 100; d += 25) {
      if (sim.feed(at(lift, d), 5, 5)?.segId === lift.id) detected = true;
    }
    assert.ok(detected);
  });

  it("resumes detection when tracking starts midway through a lift ride", () => {
    const sim = new Sim();
    sim.feed(at(lift, 500), 5);
    let m = null;
    for (let d = 505; d <= 580; d += 5) m = sim.feed(at(lift, d), 5);
    assert.equal(m?.segId, lift.id);
  });

  it("leaves a piste only after moving clearly away from it", () => {
    const sim = new Sim();
    assert.equal(sim.feed(at(sierra, 200), 0)?.name, "Sierra");
    assert.equal(sim.feed(at(sierra, 200, 20), 0.5)?.name, "Sierra");
    const candidates = [100, -100, 120, -120, 150, -150, 180, -180].map((o) => at(sierra, 200, o));
    const far = candidates.find((p) => projectLiveSegment(sierra.id, p.x, p.y)!.dist > 95);
    assert.ok(far);
    const m = sim.feed(far, 0, 30);
    assert.notEqual(m?.name, "Sierra");
  });
  it("stays on Espace Tony's Snowland parallel to the Marmottes lift", () => {
    const tony = find("piste", "Espace Tony's Snowland");
    for (const speed of [3, 6]) {
      const sim = new Sim();
      const end = lengthOf(tony);
      for (let d = 540; d <= Math.min(end, 1200); d += speed) {
        assert.notEqual(sim.feed(at(tony, d), speed)?.kind, "lift", "along " + d);
      }
    }
  });

  it("leaves a lift midway only after being off its line for more than 10 seconds", () => {
    const sim = new Sim();
    for (let d = 0; d <= 300; d += 5) sim.feed(at(lift, d), 5);
    assert.equal(sim.tracker.segId, lift.id);
    assert.equal(sim.feed(at(lift, 305, 45), 5)?.segId, lift.id);
    assert.equal(sim.feed(at(lift, 310, 55), 5, 3)?.segId, lift.id);
    assert.equal(sim.feed(at(lift, 315), 5)?.segId, lift.id);

    assert.equal(sim.feed(at(lift, 320, 45), 5)?.segId, lift.id);
    assert.equal(sim.feed(at(lift, 345, 45), 5, 5)?.segId, lift.id);
    assert.equal(sim.feed(at(lift, 370, 45), 5, 5)?.segId, lift.id);
    assert.notEqual(sim.feed(at(lift, 375, 45), 5)?.segId, lift.id);
  });

  it("detects and continuously follows every lift with GPS noise", () => {
    const rnd = random(7);
    const gauss = () =>
      Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
    const noisy = (p: { x: number; y: number; ele: number }) => ({
      x: p.x + gauss() * 6,
      y: p.y + gauss() * 6,
      ele: p.ele,
    });
    for (const l of resort.segments.filter((s) => s.kind === "lift")) {
      const sim = new Sim();
      const speed = effectiveSpeedMps(l);
      const length = lengthOf(l);
      sim.feed(at(l, 0), 0);
      let detected = -1;
      for (let sec = 1; sec * speed < length - 60; sec++) {
        const m = sim.feed(noisy(at(l, sec * speed)), speed, 1, 15);
        if (detected < 0 && m?.kind === "lift") detected = sec;
        if (detected >= 0) assert.equal(m?.kind, "lift", [l.name, sec].join(" "));
      }
      assert.ok(detected > 0 && detected <= 22, [l.name, "detected after", detected].join(" "));
    }
  });
});

describe("received friend live segment", () => {
  it("keeps the previous piste when an older client reports a lift for a stationary friend", () => {
    const receiver = new FriendSegmentTracker();
    const c = crossing();
    const h = projectLiveSegment(sierra.id, c.x, c.y)!;
    let t = 1_800_000_000_000;
    for (let d = h.along - 48; d < h.along; d += 12) {
      t += 2000;
      const [m] = receiver.update([member(at(sierra, d), t, 6, sierra)], "ABCD", t);
      assert.equal(locateMemberOnDomain(m)?.name, "Sierra");
    }
    for (let i = 0; i < 10; i++) {
      t += 2000;
      const p = { x: c.x + (i % 2) * 0.5, y: c.y };
      const [m] = receiver.update([member(p, t, 0, lift)], "ABCD", t);
      const loc = locateMemberOnDomain(m);
      assert.equal(loc?.kind, "piste");
      assert.equal(loc?.name, "Sierra");
    }
  });

  it("tracks boarding and getting off from background Android fixes without a segment", () => {
    const receiver = new FriendSegmentTracker();
    let t = 1_800_000_000_000;
    const length = lengthOf(lift);
    const send = (p: { x: number; y: number }, speed: number) => {
      t += 5000;
      return locateMemberOnDomain(receiver.update([member(p, t, speed)], "ABCD", t)[0]);
    };
    send(at(lift, 0), 0);
    send(at(lift, 25), 5);
    assert.equal(send(at(lift, 50), 5)?.name, "Combe Grosse");
    for (let d = 75; d < length; d += 25) {
      const loc = send(at(lift, d), 5);
      if (d < length - 10) assert.equal(loc?.kind, "lift", "along " + d);
    }
    send(at(sierra, 5), 3);
    const loc = send(at(sierra, 30), 5);
    assert.equal(loc?.kind, "piste");
  });

  it("displays segments sent by older clients, including legacy segment ids", () => {
    const t = 1_800_000_000_000;
    const byName = member(at(lift, 400), t, 5, lift);
    assert.equal(locateMemberOnDomain(byName)?.label, "Sur le télésiège Combe Grosse");
    const byId = { ...member(at(lift, 400), t, 5), segId: lift.id };
    assert.equal(locateMemberOnDomain(byId)?.name, "Combe Grosse");

    for (const legacyId of [false, true]) {
      const receiver = new FriendSegmentTracker();
      let loc = null;
      for (let sec = 0; sec <= 20; sec += 2) {
        const now = t + sec * 1000;
        const base = member(at(lift, 400 + sec * 5), now, 5, legacyId ? null : lift);
        const input = legacyId ? { ...base, segId: lift.id } : base;
        loc = locateMemberOnDomain(receiver.update([input], "ABCD", now)[0]);
      }
      assert.equal(loc?.kind, "lift");
      assert.equal(loc?.name, "Combe Grosse");
    }

    const oldPiste = member(at(sierra, 200), t, 0, sierra);
    assert.equal(locateMemberOnDomain(oldPiste)?.name, "Sierra");
    assert.equal(
      locateMemberOnDomain(new FriendSegmentTracker().update([oldPiste], "ABCD", t)[0])?.name,
      "Sierra",
    );
  });

  it("leaves the received payload unchanged", () => {
    const input = member(at(sierra, 200), 1_800_000_000_000, 0, sierra);
    const copy = structuredClone(input);
    new FriendSegmentTracker().update([input], "ABCD");
    assert.deepEqual(input, copy);
  });
});
