import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTravelReversed } from "./direction-arrows.ts";
import { unproject, project } from "./geo.ts";
import { catalog, segmentById, type Match } from "./network.ts";
import {
  LEGACY_OUTING_STORAGE_KEY,
  OUTINGS_STORAGE_KEY,
  dayKeyOf,
  deleteDay,
  emptyJournal,
  finishOuting,
  formatDayLabel,
  listDays,
  loadJournal,
  migrateLegacyOuting,
  newDay,
  pauseOuting,
  recapOf,
  recordFix,
  recordOnDay,
  rollover,
  saveJournal,
  startOrResume,
  todayOf,
  totalMsOf,
  type AutoStartProbe,
  type OutingDay,
  type OutingFix,
  type OutingJournal,
  type OutingVisit,
} from "./outings.ts";

const T0 = Date.parse("2026-12-29T09:00:00+01:00");

function feature(kind: "piste" | "lift", name: string) {
  const item = catalog.find((c) => c.kind === kind && c.name === name);
  assert.ok(item, name);
  const segs = item.segIds.map((id) => segmentById(id)!).sort((a, b) => b.lengthM - a.lengthM);
  const seg = segs[0];
  const match: Match = {
    segId: seg.id,
    name: seg.name,
    kind: seg.kind,
    difficulty: seg.difficulty,
    aerialway: seg.aerialway,
    distanceM: 0,
    near: false,
  };
  return { seg, match };
}

/** Fixes every 2 s along a feature, in its travel direction. */
function ride(kind: "piste" | "lift", name: string, start: number, speed = 6): OutingFix[] {
  const { seg, match } = feature(kind, name);
  const coords = isTravelReversed(seg) ? seg.coords.slice().reverse() : seg.coords;
  const pts = coords.map(([lon, lat]) => project(lon, lat));
  const out: OutingFix[] = [];
  const step = speed * 2;
  let carry = 0;
  let t = start;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let d = carry;
    while (d < len) {
      const k = d / len;
      const ll = unproject(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
      out.push({
        now: t,
        lon: ll.lon,
        lat: ll.lat,
        speedMps: speed,
        accuracy: 6,
        ele: null,
        match,
      });
      t += 2000;
      d += step;
    }
    carry = d - len;
  }
  return out;
}

function feed(j: OutingJournal, fixes: OutingFix[], probe: AutoStartProbe | null = null) {
  for (const f of fixes) {
    const r = recordFix(j, f, probe);
    j = r.journal;
    probe = r.probe;
  }
  return j;
}

function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

describe("outing recording", () => {
  it("counts distance, descent and ascent", () => {
    let j = startOrResume(emptyJournal(), T0);
    const down = ride("piste", "Grizli", T0, 8);
    j = feed(j, down);
    const t1 = down[down.length - 1].now + 2000;
    const up = ride("lift", "Marmottes", t1, 3);
    j = feed(j, up);
    const d = todayOf(j, t1)!;
    assert.ok(d.distanceM > 300, String(d.distanceM));
    assert.ok(d.downM > 50, String(d.downM));
    assert.ok(d.upM > 50, String(d.upM));
    assert.equal(d.maxMps, 8);
    assert.ok(d.movingMs > 0);
    assert.deepEqual(
      d.visits.map((v) => v.name),
      ["Grizli", "Marmottes"],
    );
    assert.ok(d.trace.length > 5);
  });

  it("keeps movement from fixes arriving faster than once a second", () => {
    const fixes = ride("piste", "Grizli", T0, 8);
    let d = newDay(T0);
    for (const f of fixes) {
      d = recordOnDay(d, f);
      d = recordOnDay(d, { ...f, now: f.now + 300 });
    }
    let plain = newDay(T0);
    for (const f of fixes) plain = recordOnDay(plain, f);
    assert.ok(Math.abs(d.distanceM - plain.distanceM) < 1);
  });
});

describe("pause", () => {
  it("excludes time, distance, vertical and speed while paused", () => {
    let j = startOrResume(emptyJournal(), T0);
    const first = ride("piste", "Grizli", T0, 6);
    j = feed(j, first);
    const pauseAt = first[first.length - 1].now + 1000;
    j = pauseOuting(j, pauseAt);
    const before = todayOf(j, pauseAt)!;
    assert.equal(before.status, "paused");

    const during = ride("piste", "Louveteau", pauseAt + 2000, 15);
    j = feed(j, during);
    const resumeAt = during[during.length - 1].now + 30 * 60_000;
    const after = todayOf(j, resumeAt)!;
    assert.equal(after.distanceM, before.distanceM);
    assert.equal(after.downM, before.downM);
    assert.equal(after.upM, before.upM);
    assert.equal(after.maxMps, before.maxMps);
    assert.equal(after.movingMs, before.movingMs);
    assert.equal(after.visits.length, before.visits.length);
    assert.equal(totalMsOf(after, resumeAt), pauseAt - T0);

    j = startOrResume(j, resumeAt);
    const resumed = ride("piste", "Louveteau", resumeAt, 6).slice(0, 10);
    j = feed(j, resumed);
    const d = todayOf(j, resumeAt)!;
    assert.equal(d.status, "running");
    // Only the movement after resuming is counted.
    assert.ok(d.distanceM - before.distanceM < 130);
    assert.ok(d.distanceM > before.distanceM);
    assert.equal(totalMsOf(d, resumeAt + 10_000), pauseAt - T0 + 10_000);
  });

  it("does not record after finishing, and resumes the same day", () => {
    let j = startOrResume(emptyJournal(), T0);
    j = finishOuting(j, T0 + 60_000);
    j = feed(j, ride("piste", "Grizli", T0 + 120_000));
    assert.equal(todayOf(j, T0)!.distanceM, 0);
    j = startOrResume(j, T0 + 3_600_000);
    assert.equal(listDays(j).length, 1);
    assert.equal(totalMsOf(todayOf(j, T0)!, T0 + 3_600_000), 60_000);
  });
});

describe("days", () => {
  it("uses the Europe/Paris calendar day", () => {
    assert.equal(dayKeyOf(Date.parse("2026-12-29T22:59:59Z")), "2026-12-29");
    assert.equal(dayKeyOf(Date.parse("2026-12-29T23:00:00Z")), "2026-12-30");
    // Summer time: midnight is 22:00 UTC.
    assert.equal(dayKeyOf(Date.parse("2026-07-01T22:00:00Z")), "2026-07-02");
  });

  it("starts automatically on the first movement on the slopes", () => {
    const fixes = ride("piste", "Grizli", T0);
    const still = fixes
      .slice(0, 20)
      .map((f) => ({ ...f, lon: fixes[0].lon, lat: fixes[0].lat, speedMps: 0 }));
    assert.equal(listDays(feed(emptyJournal(), still)).length, 0);
    const offDomain = fixes.map((f) => ({ ...f, match: null }));
    assert.equal(listDays(feed(emptyJournal(), offDomain)).length, 0);
    const j = feed(emptyJournal(), fixes);
    assert.equal(todayOf(j, T0)?.status, "running");
  });

  it("archives yesterday at midnight and starts a new day on the next movement", () => {
    const late = Date.parse("2026-12-29T23:50:00+01:00");
    let j = startOrResume(emptyJournal(), late);
    const fixes = ride("piste", "Grizli", late).slice(0, 30);
    j = feed(j, fixes);
    const lastFix = fixes[fixes.length - 1];
    const afterMidnight = Date.parse("2026-12-30T00:00:30+01:00");
    j = feed(j, [{ ...lastFix, now: afterMidnight, speedMps: 0 }]);
    const y = j.days["2026-12-29"];
    assert.equal(y.status, "finished");
    assert.equal(y.endedAt, lastFix.now);
    assert.equal(todayOf(j, afterMidnight), null);

    const morning = Date.parse("2026-12-30T09:00:00+01:00");
    j = feed(j, ride("piste", "Louveteau", morning));
    assert.deepEqual(
      listDays(j).map((d) => d.day),
      ["2026-12-30", "2026-12-29"],
    );
    assert.equal(j.days["2026-12-29"].distanceM, y.distanceM);
    assert.equal(formatDayLabel("2026-12-29", morning), "Hier");
    assert.equal(formatDayLabel("2026-12-30", morning), "Aujourd'hui");
  });

  it("closes a paused day on rollover", () => {
    const j = pauseOuting(startOrResume(emptyJournal(), T0), T0 + 60_000);
    const r = rollover(j, T0 + 86_400_000);
    assert.equal(listDays(r)[0].status, "finished");
    assert.equal(listDays(r)[0].activeMs, 60_000);
  });

  it("deletes a day and does not auto-restart a deleted today", () => {
    let j = feed(emptyJournal(), ride("piste", "Grizli", T0));
    j = deleteDay(j, "2026-12-29", T0 + 600_000);
    assert.equal(listDays(j).length, 0);
    j = feed(j, ride("piste", "Grizli", T0 + 700_000));
    assert.equal(listDays(j).length, 0);
    j = feed(j, ride("piste", "Grizli", T0 + 86_400_000));
    assert.equal(listDays(j).length, 1);
  });
});

describe("recap", () => {
  const visit = (kind: "piste" | "lift", name: string, i: number, distanceM = 500): OutingVisit => {
    const { match } = feature(kind, name);
    return {
      segId: match.segId,
      kind,
      name,
      difficulty: match.difficulty,
      aerialway: match.aerialway,
      startedAt: T0 + i * 600_000,
      endedAt: T0 + i * 600_000 + 300_000,
      distanceM,
    };
  };

  it("aggregates pistes and lifts with counts and descents", () => {
    const seq: ["piste" | "lift", string][] = [
      ["lift", "Pélevos"],
      ["piste", "Grizli"],
      ["piste", "Louveteau"],
      ["lift", "Pélevos"],
      ["piste", "Grizli"],
      ["lift", "Marmottes"],
      ["piste", "Grizli"],
    ];
    const d: OutingDay = { ...newDay(T0), visits: seq.map(([k, n], i) => visit(k, n, i)) };
    const r = recapOf(d, T0 + 3 * 3_600_000);
    assert.deepEqual(
      r.pistes.map((p) => [p.name, p.count, p.distanceM]),
      [
        ["Grizli", 3, 1500],
        ["Louveteau", 1, 500],
      ],
    );
    assert.equal(r.pistes[0].difficulty, "easy");
    assert.deepEqual(
      r.lifts.map((l) => [l.name, l.count, l.aerialway]),
      [
        ["Pélevos", 2, "gondola"],
        ["Marmottes", 1, "chair_lift"],
      ],
    );
    assert.equal(r.descents, 3);
    assert.equal(r.liftRides, 3);
    assert.equal(r.totalMs, 3 * 3_600_000);
  });

  it("counts every lift ride, including consecutive and repeated lifts", () => {
    const seq: ["piste" | "lift", string][] = [
      ["lift", "Pélevos"],
      ["lift", "Marmottes"],
      ["piste", "Grizli"],
      ["piste", "Louveteau"],
      ["lift", "Pélevos"],
      ["piste", "Grizli"],
    ];
    const visits = seq.map(([k, n], i) => visit(k, n, i));
    const d: OutingDay = { ...newDay(T0), visits };
    const before = structuredClone(d);
    const now = T0 + 3 * 3_600_000;
    assert.equal(recapOf(newDay(T0), now).liftRides, 0);
    assert.equal(
      recapOf({ ...d, visits: visits.filter((v) => v.kind === "piste") }, now).liftRides,
      0,
    );
    assert.equal(recapOf({ ...d, visits: visits.slice(0, 1) }, now).liftRides, 1);
    const r = recapOf(d, now);
    assert.equal(r.liftRides, 3);
    assert.equal(r.descents, 2);
    assert.deepEqual(d, before);

    const store = memStore();
    assert.ok(saveJournal(store, { ...emptyJournal(), days: { [d.day]: d } }));
    const loaded = todayOf(loadJournal(store, now), now)!;
    assert.equal(recapOf(loaded, now).liftRides, 3);
  });

  it("ignores brief flickers onto a neighbouring piste", () => {
    const fixes = ride("piste", "Grizli", T0, 6);
    const other = feature("piste", "Louveteau").match;
    const noisy = fixes.map((f, i) => (i % 8 === 4 ? { ...f, match: other } : f));
    let d = newDay(T0);
    for (const f of noisy) d = recordOnDay(d, f);
    assert.deepEqual(
      d.visits.map((v) => v.name),
      ["Grizli"],
    );
  });
});

describe("storage and migration", () => {
  const g = feature("piste", "Grizli").match;
  const legacy = {
    active: true,
    startedAt: T0,
    endedAt: null,
    distanceM: 4200,
    pisteMs: 1_200_000,
    liftMs: 600_000,
    maxMps: 14,
    glideSum: 0,
    glideN: 0,
    visits: [
      {
        segId: g.segId,
        kind: "piste",
        name: "Grizli",
        difficulty: "easy",
        startedAt: T0,
        endedAt: T0 + 200_000,
        distanceM: 900,
      },
    ],
    open: null,
  };

  it("moves today's ongoing outing into the new day record", () => {
    const store = memStore({ [LEGACY_OUTING_STORAGE_KEY]: JSON.stringify(legacy) });
    const now = T0 + 3_600_000;
    const j = loadJournal(store, now);
    const d = todayOf(j, now)!;
    assert.equal(d.status, "running");
    assert.equal(d.distanceM, 4200);
    assert.equal(d.maxMps, 14);
    assert.equal(d.movingMs, 1_200_000);
    assert.equal(totalMsOf(d, now), 3_600_000);
    assert.ok(d.downM > 0);
    assert.equal(recapOf(d, now).pistes[0].name, "Grizli");
    assert.ok(store.m.has(OUTINGS_STORAGE_KEY));
    assert.ok(store.m.has(LEGACY_OUTING_STORAGE_KEY));
    // Deleting it must not bring the legacy outing back.
    saveJournal(store, deleteDay(j, d.day, now));
    assert.equal(listDays(loadJournal(store, now)).length, 0);
  });

  it("archives an older legacy outing", () => {
    const d = migrateLegacyOuting(legacy, T0 + 2 * 86_400_000)!;
    assert.equal(d.day, "2026-12-29");
    assert.equal(d.status, "finished");
    assert.equal(d.activeMs, 200_000);
  });

  it("round-trips and survives corrupt data", () => {
    const store = memStore();
    const j = startOrResume(emptyJournal(), T0);
    assert.ok(saveJournal(store, j));
    assert.deepEqual(loadJournal(store, T0), j);
    assert.deepEqual(loadJournal(memStore({ [OUTINGS_STORAGE_KEY]: "{oops" }), T0), emptyJournal());
  });
});

// Runs the recap accuracy simulations with the outing tests.
await import("./recap-accuracy.test.ts");
