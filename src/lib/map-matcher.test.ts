import assert from "node:assert/strict";
import test from "node:test";
import { buildDayReplay } from "./day-replay.ts";
import { isTravelReversed } from "./direction-arrows.ts";
import { project } from "./geo.ts";
import { matchTrack, type MatcherInput } from "./map-matcher.ts";
import { matchHere, resort, segmentById, type Segment } from "./network.ts";
import { pushFix } from "./outing-filter.ts";
import {
  buildDay,
  logSample,
  recap,
  runRecap,
  simulate,
  truthStats,
  type SimFix,
} from "./recap-sim.ts";

/** Segment name of a truth leg ("piste:Avenue", "piste:link:Liaison"). */
function legName(leg: string): string {
  return leg === "stop" ? "" : leg.slice(leg.lastIndexOf(":") + 1);
}

function segCumDist(seg: Segment): number[] {
  const cum = [0];
  for (let i = 1; i < seg.coords.length; i++) {
    const a = project(seg.coords[i - 1][0], seg.coords[i - 1][1]);
    const b = project(seg.coords[i][0], seg.coords[i][1]);
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return cum;
}

function makeSegmentTrack(
  specs: (string | [string, number, number])[],
  dtS = 2,
): { t: number; lon: number; lat: number; ele: number; speedMps: number; segName: string; segId: string }[] {
  const out: {
    t: number;
    lon: number;
    lat: number;
    ele: number;
    speedMps: number;
    segName: string;
    segId: string;
  }[] = [];
  let t = Date.UTC(2026, 1, 14, 9, 0, 0);
  for (const spec of specs) {
    const [name, f0 = 0, f1 = 1] = typeof spec === "string" ? [spec, 0, 1] : spec;
    const segs = resort.segments.filter((s) => s.name === name);
    assert.ok(segs.length > 0, `segment ${name} exists`);
    const seg = segs.reduce((a, b) => (b.lengthM > a.lengthM ? b : a));
    const cum = segCumDist(seg);
    const total = cum[cum.length - 1];
    const speed = seg.kind === "lift" ? 3.8 : 7.5;
    const rev = isTravelReversed(seg);
    const steps = Math.max(15, Math.round((Math.abs(f1 - f0) * total) / (speed * dtS)));
    for (let i = 0; i <= steps; i++) {
      const frac = f0 + (f1 - f0) * (i / steps);
      const d = (rev ? 1 - frac : frac) * total;
      let j = 1;
      while (j < cum.length - 1 && cum[j] < d) j++;
      const u = cum[j] > cum[j - 1] ? (d - cum[j - 1]) / (cum[j] - cum[j - 1]) : 0;
      out.push({
        t,
        lon: seg.coords[j - 1][0] + (seg.coords[j][0] - seg.coords[j - 1][0]) * u,
        lat: seg.coords[j - 1][1] + (seg.coords[j][1] - seg.coords[j - 1][1]) * u,
        ele: (seg.coords[j - 1][2] ?? 2000) * (1 - u) + (seg.coords[j][2] ?? 2000) * u,
        speedMps: speed,
        segName: seg.name,
        segId: seg.id,
      });
      t += dtS * 1000;
    }
  }
  return out;
}

type NoisyFix = { t: number; lon: number; lat: number; acc: number; speed: number; alt: number };

function addNoiseAndSpikes(
  tr: ReturnType<typeof makeSegmentTrack>,
  sigmaM: number,
  seed: number,
  spikeEvery = 0,
): NoisyFix[] {
  let st = seed >>> 0;
  const rng = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) * Math.cos(2 * Math.PI * rng());
  return tr.map((p, idx) => {
    const spike = spikeEvery > 0 && idx > 5 && idx % spikeEvery === Math.floor(spikeEvery / 2) ? 1 : 0;
    return {
      t: p.t,
      lon: p.lon + (gauss() * sigmaM + spike * 220) / (111320 * Math.cos((p.lat * Math.PI) / 180)),
      lat: p.lat + (gauss() * sigmaM - spike * 140) / 111320,
      alt: p.ele + gauss() * 2,
      acc: Math.max(6, Math.round(sigmaM * 1.3)),
      speed: p.speedMps,
    };
  });
}

function evalTrajectory(fixes: NoisyFix[], truth: { segName: string; lon: number; lat: number }[]) {
  // Before: naive per-fix matchHere on raw fixes
  let okBefore = 0;
  let uphillBefore = 0;
  let teleportsBefore = 0;
  let prevRaw: { x: number; y: number } | null = null;
  let prevSegBefore: string | null = null;
  let prevAlongBefore = 0;

  for (let i = 0; i < fixes.length; i++) {
    const f = fixes[i];
    const m = matchHere(f.lon, f.lat);
    if (m?.name === truth[i].segName) okBefore++;
    const xy = project(f.lon, f.lat);
    if (prevRaw && Math.hypot(xy.x - prevRaw.x, xy.y - prevRaw.y) > 150) teleportsBefore++;
    prevRaw = xy;

    if (m && m.kind === "piste") {
      const seg = segmentById(m.segId);
      if (seg) {
        // Approximate progress along piste
        const a = project(seg.coords[0][0], seg.coords[0][1]);
        const b = project(seg.coords[seg.coords.length - 1][0], seg.coords[seg.coords.length - 1][1]);
        const rev = isTravelReversed(seg);
        const sx = rev ? b.x : a.x;
        const sy = rev ? b.y : a.y;
        const ex = rev ? a.x : b.x;
        const ey = rev ? a.y : b.y;
        const dx = ex - sx;
        const dy = ey - sy;
        const l = Math.hypot(dx, dy) || 1;
        const along = ((xy.x - sx) * dx + (xy.y - sy) * dy) / l;
        if (prevSegBefore === m.segId && along < prevAlongBefore - 8) uphillBefore++;
        prevSegBefore = m.segId;
        prevAlongBefore = along;
      }
    } else {
      prevSegBefore = null;
    }
  }

  // After: filter + HMM Viterbi matchTrack
  let filt = null;
  const inputs: MatcherInput[] = [];
  const usedTruth: { segName: string }[] = [];
  for (let i = 0; i < fixes.length; i++) {
    const f = fixes[i];
    const res = pushFix(filt, {
      now: f.t,
      lon: f.lon,
      lat: f.lat,
      accuracy: f.acc,
      speedMps: f.speed,
      ele: f.alt,
      match: null,
    });
    filt = res.state;
    for (const c of res.ready) {
      inputs.push({
        t: c.t,
        x: c.x,
        y: c.y,
        acc: c.acc,
        ele: c.ele,
        speedMps: c.v ?? c.gps,
        vx: c.x - c.refX,
        vy: c.y - c.refY,
        stopped: c.stopped,
        climbMps: res.climb,
      });
      usedTruth.push(truth[i]);
    }
  }
  const { points } = matchTrack(inputs);
  let okAfter = 0;
  let uphillAfter = 0;
  let teleportsAfter = 0;
  let nonSynth = 0;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (!pt.bridged && nonSynth < usedTruth.length) {
      const name = pt.segId ? segmentById(pt.segId)?.name : null;
      if (name === usedTruth[nonSynth].segName) okAfter++;
      nonSynth++;
    }
    if (i > 0) {
      const prev = points[i - 1];
      if (pt.t - prev.t <= 10_000 && Math.hypot(pt.x - prev.x, pt.y - prev.y) > 150) {
        teleportsAfter++;
      }
      if (
        pt.kind === "piste" &&
        pt.segId &&
        pt.segId === prev.segId &&
        pt.t - prev.t <= 60_000 &&
        pt.alongM < prev.alongM - 1
      ) {
        uphillAfter++;
      }
    }
  }

  return {
    before: {
      correctPct: (okBefore / Math.max(1, fixes.length)) * 100,
      uphill: uphillBefore,
      teleports: teleportsBefore,
    },
    after: {
      correctPct: (okAfter / Math.max(1, nonSynth)) * 100,
      uphill: uphillAfter,
      teleports: teleportsAfter,
    },
  };
}

test("whole-day HMM matching across 5m / 8m / 12m noise eliminates uphill & teleport jumps", () => {
  const day = buildDay();
  const ts = truthStats(simulate(day, { sigma: 5, acc: 8, dtS: 2, seed: 1 }).truth);

  for (const [sigma, acc, seed] of [
    [5, 8, 1],
    [8, 12, 2],
    [12, 18, 3],
  ] as const) {
    const sim = simulate(day, { sigma, acc, dtS: 2, seed });
    let lastLeg = "";
    const truthForFixes: { segName: string; lon: number; lat: number }[] = sim.truth.map(
      (tp) => {
        if (tp.leg !== "stop") lastLeg = legName(tp.leg);
        return { segName: lastLeg, lon: 0, lat: 0 };
      },
    );
    const ev = evalTrajectory(sim.fixes, truthForFixes);

    assert.ok(
      ev.after.correctPct >= 96,
      `sigma=${sigma}m correct segment ${ev.after.correctPct.toFixed(1)}% >= 96%`,
    );
    assert.ok(
      ev.after.correctPct >= ev.before.correctPct,
      `sigma=${sigma}m HMM improves correct segment (${ev.before.correctPct.toFixed(1)}% -> ${ev.after.correctPct.toFixed(1)}%)`,
    );
    assert.equal(ev.after.uphill, 0, `sigma=${sigma}m has 0 uphill jumps on pistes`);
    assert.equal(ev.after.teleports, 0, `sigma=${sigma}m has 0 teleports >150m`);

    const r = recap(runRecap(logSample(sim.fixes), "after"));
    assert.equal(r.descents, ts.descents, `sigma=${sigma}m exact descentes count`);
    assert.equal(r.liftRides, ts.lifts, `sigma=${sigma}m exact lifts count`);
    assert.ok(
      Math.abs(r.distanceM - ts.dist) / ts.dist < 0.06,
      `sigma=${sigma}m distance within 6% (${Math.round(r.distanceM)} vs ${Math.round(ts.dist)})`,
    );
  }
});

test("mid-day GPS gaps of 90 s, 4 min and 10 min preserve descentes and lifts", () => {
  const day = buildDay();
  const sim = simulate(day, { sigma: 5, acc: 8, dtS: 2, seed: 11 });
  const ts = truthStats(sim.truth);
  const t0 = sim.fixes[0].t;
  const sampled = logSample(sim.fixes);

  // 90 s and 4 min mid-day gaps must keep every descente and lift
  for (const [gapS, everyS] of [
    [90, 600],
    [240, 900],
  ] as const) {
    const kept = sampled.filter((f) => {
      const s = (f.t - t0) / 1000;
      return s < 300 || s % everyS > gapS;
    });
    const r = recap(runRecap(kept, "after"));
    assert.equal(r.descents, ts.descents, `gap ${gapS}s keeps all ${ts.descents} descentes`);
    assert.equal(r.liftRides, ts.lifts, `gap ${gapS}s keeps all ${ts.lifts} lifts`);
    assert.ok(
      Math.abs(r.distanceM - ts.dist) / ts.dist < 0.06,
      `gap ${gapS}s distance within 6% (${Math.round(r.distanceM)} vs ${Math.round(ts.dist)})`,
    );
  }

  // 10 min mid-day gap bridges cleanly without losing lifts or exploding distance
  const kept10 = sampled.filter((f) => {
    const s = (f.t - t0) / 1000;
    return s < 300 || s % 1500 > 600;
  });
  const r10 = recap(runRecap(kept10, "after"));
  assert.equal(r10.liftRides, ts.lifts, "10 min gap keeps all lifts");
  assert.ok(r10.descents >= ts.descents - 1, "10 min gap keeps at least n-1 descentes");
});

test("tight zones (Marmottes, Écureuil/Tétras, Roubines/Boulevarde, Front de Neige) resist noise and GPS spikes", () => {
  const zones: [string, (string | [string, number, number])[]][] = [
    ["Marmottes", ["Marmottes"]],
    ["Écureuil", ["Écureuil"]],
    ["Tétras", ["Tétras"]],
    ["Roubines + Boulevarde", ["Roubines", "Boulevarde"]],
    ["Front de Neige", ["Front de Neige"]],
  ];

  for (const [label, specs] of zones) {
    const tr = makeSegmentTrack(specs);
    const fixes = addNoiseAndSpikes(tr, 8, 42, 70);
    const ev = evalTrajectory(fixes, tr);
    assert.ok(
      ev.after.correctPct >= 90,
      `${label}: HMM correct segment ${ev.after.correctPct.toFixed(1)}% >= 90% (was ${ev.before.correctPct.toFixed(1)}%)`,
    );
    assert.equal(ev.after.uphill, 0, `${label}: 0 uphill jumps`);
    assert.equal(ev.after.teleports, 0, `${label}: 0 spike teleports (was ${ev.before.teleports})`);
  }
});

test("joining long pistes mid-way at Front de Neige never jumps replay to piste top or moves uphill", () => {
  const tr = makeSegmentTrack([
    "Mercantour",
    "Cabane",
    ["Avenue", 0.65, 1],
    ["Chastillon", 0.45, 1],
    "Front de Neige",
  ]);
  const fixes = addNoiseAndSpikes(tr, 8, 99, 80);
  const outing = runRecap(fixes, "after");
  const tl = buildDayReplay(outing);
  assert.ok(tl, "replay timeline built");

  const avenue = tl.visits.find((v) => v.visit.name === "Avenue");
  const chastillon = tl.visits.find((v) => v.visit.name === "Chastillon");
  assert.ok(avenue && avenue.fromFraction >= 0.45, `Avenue joined mid-way (from=${avenue?.fromFraction})`);
  assert.ok(
    chastillon && chastillon.fromFraction >= 0.2,
    `Chastillon joined mid-way (from=${chastillon?.fromFraction})`,
  );

  for (const v of tl.visits) {
    if (v.visit.kind === "piste") {
      assert.ok(v.toFraction >= v.fromFraction, `${v.visit.name} never reverses uphill`);
    }
  }
});

test("performance: 30,000 fixes match quickly without UI freeze", () => {
  const day = buildDay();
  const sim = simulate(day, { sigma: 8, acc: 12, dtS: 2, seed: 5 });
  const base: MatcherInput[] = sim.fixes.map((f) => {
    const xy = project(f.lon, f.lat);
    return {
      t: f.t,
      x: xy.x,
      y: xy.y,
      acc: f.acc,
      ele: f.alt,
      speedMps: f.speed,
      vx: 0,
      vy: 0,
      stopped: false,
      climbMps: 0,
    };
  });
  const inputs: MatcherInput[] = [];
  const t0 = base[0].t;
  for (let i = 0; i < 30_000; i++) {
    const src = base[i % base.length];
    inputs.push({ ...src, t: t0 + i * 2000 });
  }
  const start = performance.now();
  const { points } = matchTrack(inputs);
  const elapsedMs = performance.now() - start;
  assert.ok(points.length >= 30_000);
  assert.ok(elapsedMs < 2500, `30k fixes matched in ${Math.round(elapsedMs)}ms (<2500ms)`);
});

test("replay at 12 m noise never hops or jumps back to a piste top on the official plan", () => {
  const sim = simulate(buildDay(), { sigma: 12, acc: 18, dtS: 2, seed: 3 });
  const tl = buildDayReplay(runRecap(logSample(sim.fixes), "after"));
  assert.ok(tl, "replay built");
  for (let i = 1; i < tl.steps.length; i++) {
    const s = tl.steps[i];
    if (s.kind !== "glide") continue;
    const d = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
    assert.ok(d <= 150, "replay jump of " + Math.round(d) + " px on the official plan");
  }
  for (const v of tl.visits) {
    if (v.visit.kind === "piste") assert.ok(v.toFraction >= v.fromFraction, v.visit.name + " downhill");
  }
  const vallon = tl.visits.filter((v) => v.visit.name === "Vallon");
  const last = vallon[vallon.length - 1];
  assert.ok(last.fromFraction > 0.5, "second Vallon pass starts mid-way, not at the top: " + last.fromFraction);
});

test("replay across seeds 1-5 and 5/8/12 m noise has no glide over 150 px on official plan (Chamois/Coq, Vallon/Clairière)", () => {
  const legs = buildDay();
  for (const sigma of [5, 8, 12]) {
    for (const seed of [1, 2, 3, 4, 5]) {
      const sim = simulate(legs, { sigma, acc: sigma * 1.5, dtS: 2, seed });
      const tl = buildDayReplay(runRecap(sim.fixes, "after"));
      assert.ok(tl, `replay built (sigma=${sigma}, seed=${seed})`);
      for (const s of tl.steps) {
        if (s.kind !== "glide") continue;
        const d = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y);
        assert.ok(
          d <= 150,
          `sigma=${sigma} seed=${seed}: glide ${Math.round(d)}px > 150px`,
        );
        assert.equal(s.hop, false, `sigma=${sigma} seed=${seed}: unexpected hop`);
      }
      for (const v of tl.visits) {
        if (v.visit.kind === "piste") {
          assert.ok(
            v.toFraction >= v.fromFraction,
            `sigma=${sigma} seed=${seed} ${v.visit.name}: never uphill`,
          );
        }
      }
    }
  }
});
