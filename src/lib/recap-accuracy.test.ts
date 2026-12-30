import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDayReplay, hasReplayableVisits } from "./day-replay.ts";
import { loadJournal, recapOf, saveJournal, type OutingDay } from "./outings.ts";
import {
  adaptiveSample,
  buildDay,
  logSample,
  recap,
  runRecap,
  simulate,
  truthStats,
  type SimFix,
} from "./recap-sim.ts";

type Row = {
  label: string;
  truthKm: number;
  beforeErr: number;
  afterErr: number;
  before: string;
  after: string;
};
const rows: Row[] = [];

function pct(v: number, truth: number) {
  return ((v - truth) / truth) * 100;
}

function measure(label: string, truthDist: number, truthDesc: number, truthLifts: number, fixes: SimFix[]) {
  const b = recap(runRecap(fixes, "before"));
  const a = recap(runRecap(fixes, "after"));
  rows.push({
    label,
    truthKm: truthDist / 1000,
    beforeErr: pct(b.distanceM, truthDist),
    afterErr: pct(a.distanceM, truthDist),
    before: `${(b.distanceM / 1000).toFixed(2)} km | ${b.descents}/${truthDesc} | ${b.liftRides}/${truthLifts} | ${b.pistes.length} | ${Math.round(b.maxMps * 3.6)}`,
    after: `${(a.distanceM / 1000).toFixed(2)} km | ${a.descents}/${truthDesc} | ${a.liftRides}/${truthLifts} | ${a.pistes.length} | ${Math.round(a.maxMps * 3.6)}`,
  });
  return { b, a };
}

describe("recap accuracy on simulated days", () => {
  const day = buildDay();

  for (const [sigma, limit] of [
    [3, 5],
    [5, 5],
    [8, 10],
    [12, 16],
  ] as const) {
    it(`distance stays close with GPS noise of ${sigma} m`, () => {
      for (const seed of [1, 2]) {
        const { truth, fixes } = simulate(day, { sigma, acc: Math.max(5, sigma * 1.6), dtS: 2, seed });
        const ts = truthStats(truth);
        const { a } = measure(`bruit ${sigma} m (essai ${seed})`, ts.dist, ts.descents, ts.lifts, logSample(fixes));
        assert.ok(Math.abs(pct(a.distanceM, ts.dist)) <= limit, `${pct(a.distanceM, ts.dist).toFixed(1)} %`);
        if (sigma <= 8) {
          assert.equal(a.descents, ts.descents);
          assert.equal(a.liftRides, ts.lifts);
        }
      }
    });
  }

  it("a 25 min lunch break adds almost nothing", () => {
    for (const sigma of [3, 5, 8]) {
      const withLunch = simulate(buildDay(25 * 60), { sigma, acc: sigma * 1.6, dtS: 2, seed: 3 });
      const noLunch = simulate(buildDay(0), { sigma, acc: sigma * 1.6, dtS: 2, seed: 3 });
      const a1 = recap(runRecap(logSample(withLunch.fixes), "after")).distanceM;
      const a0 = recap(runRecap(logSample(noLunch.fixes), "after")).distanceM;
      const b1 = recap(runRecap(logSample(withLunch.fixes), "before")).distanceM;
      const b0 = recap(runRecap(logSample(noLunch.fixes), "before")).distanceM;
      rows.push({
        label: `pause 25 min, bruit ${sigma} m : ajout`,
        truthKm: 0,
        beforeErr: 0,
        afterErr: 0,
        before: `+${Math.round(b1 - b0)} m`,
        after: `+${Math.round(a1 - a0)} m`,
      });
      assert.ok(a1 - a0 < 200, `sigma ${sigma}: +${Math.round(a1 - a0)} m`);
    }
  });

  for (const dtS of [1, 2, 5, 10]) {
    it(`sampling every ${dtS} s`, () => {
      const { truth, fixes } = simulate(day, { sigma: 5, acc: 8, dtS, seed: 1 });
      const ts = truthStats(truth);
      const sampled = dtS === 1 ? logSample(fixes) : fixes;
      const { a } = measure(`1 position / ${dtS} s, bruit 5 m`, ts.dist, ts.descents, ts.lifts, sampled);
      assert.ok(Math.abs(pct(a.distanceM, ts.dist)) <= 6, `${pct(a.distanceM, ts.dist).toFixed(1)} %`);
      assert.equal(a.descents, ts.descents);
      assert.equal(a.liftRides, ts.lifts);
    });
  }

  it("v1.6 adaptive sampling in the background", () => {
    const { truth, fixes } = simulate(day, { sigma: 5, acc: 8, dtS: 1, seed: 1 });
    const ts = truthStats(truth);
    const sampled = adaptiveSample(fixes, truth);
    const { a } = measure("v1.6 adaptatif, bruit 5 m", ts.dist, ts.descents, ts.lifts, sampled);
    assert.ok(Math.abs(pct(a.distanceM, ts.dist)) <= 6, `${pct(a.distanceM, ts.dist).toFixed(1)} %`);
    assert.equal(a.descents, ts.descents);
    assert.equal(a.liftRides, ts.lifts);
  });

  it("short GPS gaps keep descent and lift counts", () => {
    const { truth, fixes } = simulate(day, { sigma: 5, acc: 8, dtS: 2, seed: 1 });
    const ts = truthStats(truth);
    const t0 = fixes[0].t;
    const kept = logSample(fixes).filter((f) => ((f.t - t0) / 1000) % 600 > 90);
    const { a } = measure("trous de 90 s, bruit 5 m", ts.dist, ts.descents, ts.lifts, kept);
    assert.equal(a.descents, ts.descents);
    assert.equal(a.liftRides, ts.lifts);
  });

  it("an isolated speed spike is ignored", () => {
    const { truth, fixes } = simulate(day, { sigma: 4, acc: 6, dtS: 2, seed: 2 });
    const ts = truthStats(truth);
    const spiked = fixes.map((f, i) => (i === 400 ? { ...f, speed: 27 } : f));
    const { b, a } = measure("pic de vitesse 97 km/h", ts.dist, ts.descents, ts.lifts, logSample(spiked));
    assert.ok(b.maxMps * 3.6 > 90);
    assert.ok(Math.abs(a.maxMps * 3.6 - ts.maxS * 3.6) <= 3.5, `${(a.maxMps * 3.6).toFixed(1)}`);
  });

  it("top speed stays within about 3 km/h", () => {
    for (const sigma of [3, 5, 8]) {
      const { truth, fixes } = simulate(day, { sigma, acc: sigma * 1.6, dtS: 2, seed: 1 });
      const ts = truthStats(truth);
      const a = recap(runRecap(logSample(fixes), "after"));
      assert.ok(Math.abs(a.maxMps * 3.6 - ts.maxS * 3.6) <= 3.5, `sigma ${sigma}: ${(a.maxMps * 3.6).toFixed(1)}`);
    }
  });

  it("positions reported worse than 25 m are still counted", () => {
    const { truth, fixes } = simulate(day, { sigma: 8, acc: 30, dtS: 2, seed: 1 });
    const ts = truthStats(truth);
    const { b, a } = measure("précision annoncée 30 m", ts.dist, ts.descents, ts.lifts, logSample(fixes));
    assert.equal(b.distanceM, 0);
    assert.ok(a.distanceM > ts.dist * 0.9);
    assert.ok(a.maxMps > 0, "top speed still estimated");
    assert.ok(a.maxMps * 3.6 < ts.maxS * 3.6 + 6, `${(a.maxMps * 3.6).toFixed(1)}`);
  });

  it("an outing saved by the previous version still displays, and the replay still works", () => {
    const { fixes } = simulate(day, { sigma: 5, acc: 8, dtS: 2, seed: 1 });
    const old = runRecap(logSample(fixes), "before");
    const stored = JSON.stringify({ version: 1, suppressedDay: null, days: { [old.day]: old } });
    const m = new Map<string, string>([["isola-piste:outings-v1", stored]]);
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    const loaded = loadJournal(store, old.lastSeenAt + 1000);
    const d = loaded.days[old.day] as OutingDay;
    assert.ok(d);
    const r = recapOf(d, d.lastSeenAt);
    assert.equal(Math.round(r.distanceM), Math.round(old.distanceM));
    assert.equal(r.descents, recapOf(old, old.lastSeenAt).descents);
    assert.ok(hasReplayableVisits(d));
    const replay = buildDayReplay(d);
    assert.ok(replay && replay.totalDurationSec > 0);

    const fresh = runRecap(logSample(fixes), "after");
    assert.ok(saveJournal(store, { version: 1, suppressedDay: null, days: { [fresh.day]: fresh } }));
    const back = loadJournal(store, fresh.lastSeenAt + 1000).days[fresh.day];
    assert.equal(Math.round(back.distanceM), Math.round(fresh.distanceM));
    assert.ok(hasReplayableVisits(back));
    const replay2 = buildDayReplay(back);
    assert.ok(replay2 && replay2.totalDurationSec > 0);
    assert.ok(back.trace.length > 5);
  });

  it("prints the before/after table", () => {
    console.log("\nCas | réel | avant (distance | descentes | remontées | pistes | vmax) | après");
    for (const r of rows) console.log(`${r.label} | ${r.truthKm.toFixed(2)} km | ${r.before} | ${r.after}`);
  });
});
