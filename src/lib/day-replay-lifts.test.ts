import { project } from "./geo.ts";
import { pointAtAlong } from "./map-matcher.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDayReplay, sampleDayReplay, type ReplayVisitStep, type ReplayStep } from "./day-replay.ts";
import { officialTrace } from "./official-map-snap.ts";
import { segmentById } from "./network.ts";
import type { OutingDay, OutingVisit } from "./outings.ts";
import { buildDay, runRecap, simulate } from "./recap-sim.ts";

function check(day: OutingDay, label: string) {
  const tl = buildDayReplay(day);
  assert.ok(tl, label);
  let lifts = 0;
  for (const v of tl.visits) {
    if (v.visit.kind !== "lift") {
      assert.ok(v.toFraction >= v.fromFraction, label + " downhill " + v.visit.name);
      continue;
    }
    const full = officialTrace(v.visit.segId);
    if (!full) continue;
    lifts++;
    assert.equal(v.fromFraction, 0, label + " " + v.visit.name + " starts at the bottom");
    assert.equal(v.toFraction, 1, label + " " + v.visit.name + " ends at the top");
    assert.deepEqual(v.trace[0], full[0], label + " bottom station");
    assert.deepEqual(v.trace[v.trace.length - 1], full[full.length - 1], label + " top station");
  }
  assert.ok(lifts > 0, label + " has lifts");

  for (let i = 1; i < tl.visits.length; i++) {
    const prev: ReplayVisitStep = tl.visits[i - 1];
    const cur: ReplayVisitStep = tl.visits[i];
    const a = prev.trace[prev.trace.length - 1];
    const b = cur.trace[0];
    const between: ReplayStep[] = tl.steps.filter(
      (s) => s.startSec >= prev.endSec - 1e-8 && s.endSec <= cur.startSec + 1e-8,
    );
    const glides: ReplayStep[] = between.filter((s: ReplayStep) => s.kind === "glide");
    const labelT = label + " " + prev.visit.name + " -> " + cur.visit.name;
    for (const g of glides) {
      if (g.kind !== "glide") continue;
      assert.ok(Math.hypot(g.to.x - g.from.x, g.to.y - g.from.y) < 150, labelT + " glide < 150 px");
      assert.equal(g.hop, false, labelT);
    }
    // Every transition is continuous, including from a piste to a lift station.
    for (let t = prev.endSec - 0.01; t <= cur.startSec + 0.01; t += 0.05) {
      const p = sampleDayReplay(tl, t);
      const q = sampleDayReplay(tl, Math.min(cur.startSec + 0.01, t + 0.05));
      assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 150, labelT + " continuous");
    }
    if (
      cur.visit.kind === "lift" &&
      prev.visit.kind === "piste" &&
      Math.hypot(a[0] - b[0], a[1] - b[1]) > 1
    ) {
      assert.equal(glides.length, 1, labelT + " visible connection");
      const g = glides[0];
      assert.ok(g.durationSec >= 0.5, labelT + " long enough to see");
    }
  }
}

test("lifts run from bottom to top and connections stay continuous, with and without a stored trace", () => {
  const legs = buildDay();
  for (const sigma of [5, 8, 12]) {
    for (const seed of [1, 2, 3]) {
      const day = runRecap(
        simulate(legs, { sigma, acc: sigma * 1.5, dtS: 2, seed }).fixes,
        "after",
      );
      check(day, "matched " + sigma + "/" + seed);
    
      check(withoutTrace(day), "legacy " + sigma + "/" + seed);
    }
  }
});

test("Calada to the bottom of Valette is a visible glide, even when Calada ends early", () => {
  const t0 = Date.parse("2026-12-30T09:40:00+01:00");
  const visit = (segId: string, i: number, distanceM: number): OutingVisit => {
    const s = segmentById(segId)!;
    return {
      segId,
      kind: s.kind === "lift" ? "lift" : "piste",
      name: s.name,
      difficulty: s.difficulty,
      aerialway: s.aerialway,
      startedAt: t0 + i * 240_000,
      endedAt: t0 + (i + 1) * 240_000 - 1000,
      distanceM,
    };
  };
  const visits = [
    visit("w31398847", 0, 1446), // Calada
    visit("w23100272", 1, 200), // Vallon
    visit("w23079742", 2, 1920), // Valette
    visit("w23100298", 3, 1700), // Chamois Chapland
  ];
  const day = {
    day: "2026-12-30",
    status: "finished",
    startedAt: t0,
    endedAt: t0 + 960_000,
    lastSeenAt: t0 + 960_000,
    visits,
  } as OutingDay;
  check(day, "legacy Calada");

  // Only the very first and last lift of the day may be partial.
  const bottom = projectedOnLift(0.3);
  const upper = projectedOnLift(0.7);
  const first = buildDayReplay({ ...day, visits, trace: undefined });
  assert.ok(first);
  const single = [
    visit("w23079742", 0, 300),
    visit("w23100298", 1, 1700),
    visit("w23079742", 2, 1920),
    visit("w23100298", 3, 1700),
    visit("w23079742", 4, 300),
  ];
  const endPts: [number, number][] = [bottom];
  for (const [id, f0, f1] of [
    ["w23079742", 0.3, 1],
    ["w23100298", 0, 0.66],
    ["w23079742", 0, 1],
    ["w23100298", 0, 0.66],
    ["w23079742", 0, 0.7],
  ] as const) {
    for (let k = 1; k <= 20; k++) endPts.push(along(id, f0 + ((f1 - f0) * k) / 20));
  }
  assert.deepEqual(endPts[endPts.length - 1], upper);
  const partial = buildDayReplay({ ...day, visits: single, trace: endPts })!;
  assert.ok(Math.abs(partial.visits[0].fromFraction - 0.3) < 0.05);
  assert.equal(partial.visits[0].toFraction, 1);
  assert.equal(partial.visits[2].fromFraction, 0);
  assert.equal(partial.visits[2].toFraction, 1);
  assert.equal(partial.visits[4].fromFraction, 0);
  assert.ok(Math.abs(partial.visits[4].toFraction - 0.7) < 0.05);

  // A piste ending away from the lift still glides to its bottom station.
  const direct = buildDayReplay({
    ...day,
    visits: [visit("w31398847", 0, 1446), visit("w23079742", 1, 1920), visit("w23100298", 2, 1700)],
  })!;
  const glide = direct.steps.find(
    (s) =>
      s.kind === "glide" &&
      s.startSec >= direct.visits[0].endSec &&
      s.endSec <= direct.visits[1].startSec,
  );
  assert.ok(glide && glide.kind === "glide", "Calada -> Valette glide");
  assert.equal(glide.hop, false);
  assert.ok(Math.hypot(glide.to.x - glide.from.x, glide.to.y - glide.from.y) < 150);
});

function along(id: string, f: number): [number, number] {
  const s = segmentById(id)!;
  let length = 0;
  for (let i = 1; i < s.coords.length; i++) {
    const a = project(s.coords[i - 1][0], s.coords[i - 1][1]);
    const b = project(s.coords[i][0], s.coords[i][1]);
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  const p = pointAtAlong(id, f * length)!;
  return [p.x, p.y];
}
function projectedOnLift(f: number): [number, number] {
  return along("w23079742", f);
}

function withoutTrace(day: OutingDay): OutingDay {
  const copy: Partial<OutingDay> = { ...day };
  delete copy.trace;
  return copy as OutingDay;
}
