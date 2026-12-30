import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OfficialTracePoint } from "../data/official-map-traces.ts";
import {
  buildDayReplay,
  computeFollowViewBox,
  computeOverviewViewBox,
  formatPauseMinutes,
  hasReplayableVisits,
  INTRO_DURATION_SEC,
  OUTRO_DURATION_SEC,
  sampleDayReplay,
  sliceTraceToFraction,
} from "./day-replay.ts";
import type { OutingDay, OutingVisit } from "./outings.ts";

const MIN = 60_000;
const BASE_TS = Date.UTC(2026, 11, 30, 8, 30, 0); // 09:30 Europe/Paris

function makeVisit(partial: Partial<OutingVisit> & { segId: string; startedAt: number; endedAt: number }): OutingVisit {
  return {
    kind: "piste",
    name: "Test",
    difficulty: "easy",
    aerialway: null,
    distanceM: 1200,
    ...partial,
  };
}

function makeDay(visits: OutingVisit[]): Pick<OutingDay, "day" | "visits" | "startedAt" | "endedAt" | "lastSeenAt"> {
  const startedAt = visits.length ? Math.min(...visits.map((v) => v.startedAt)) : BASE_TS;
  const endedAt = visits.length ? Math.max(...visits.map((v) => v.endedAt)) : BASE_TS;
  return {
    day: "2026-12-30",
    visits,
    startedAt,
    endedAt,
    lastSeenAt: endedAt,
  };
}

const FAKE_TRACES: Record<string, readonly OfficialTracePoint[]> = {
  liftA: [
    [1000, 1000],
    [1000, 500],
  ],
  pisteB: [
    [1005, 500], // touches liftA end (dist 5 < 14)
    [1100, 750],
    [1200, 1000],
  ],
  liftC: [
    [1500, 1100], // far from pisteB end (dist ~316 >= 14 -> triggers glide)
    [1500, 450],
  ],
};

const fakeLookup = (id: string) => FAKE_TRACES[id] ?? null;

describe("day-replay timeline builder", () => {
  it("orders visits chronologically regardless of input order", () => {
    const v1 = makeVisit({ segId: "liftA", kind: "lift", name: "Mercantour", difficulty: null, aerialway: "gondola", startedAt: BASE_TS, endedAt: BASE_TS + 8 * MIN });
    const v2 = makeVisit({ segId: "pisteB", kind: "piste", name: "Coq", difficulty: "intermediate", startedAt: BASE_TS + 8 * MIN + 30_000, endedAt: BASE_TS + 14 * MIN });

    const tl = buildDayReplay(makeDay([v2, v1]), fakeLookup);
    assert.ok(tl);
    assert.equal(tl.visits.length, 2);
    assert.equal(tl.visits[0].visit.segId, "liftA");
    assert.equal(tl.visits[1].visit.segId, "pisteB");
    assert.equal(tl.skippedVisits, 0);
  });

  it("skips visits with missing official traces gracefully", () => {
    const v1 = makeVisit({ segId: "liftA", kind: "lift", name: "Mercantour", startedAt: BASE_TS, endedAt: BASE_TS + 6 * MIN });
    const missing = makeVisit({ segId: "w_unknown_999", kind: "piste", name: "Hors-piste", startedAt: BASE_TS + 7 * MIN, endedAt: BASE_TS + 11 * MIN });
    const v2 = makeVisit({ segId: "pisteB", kind: "piste", name: "Coq", startedAt: BASE_TS + 12 * MIN, endedAt: BASE_TS + 18 * MIN });

    const tl = buildDayReplay(makeDay([v1, missing, v2]), fakeLookup);
    assert.ok(tl);
    assert.equal(tl.visits.length, 2);
    assert.equal(tl.skippedVisits, 1);

    // Day with only missing traces returns null
    assert.equal(buildDayReplay(makeDay([missing]), fakeLookup), null);
    assert.equal(hasReplayableVisits(makeDay([missing]), fakeLookup), false);
    assert.equal(hasReplayableVisits(makeDay([v1, missing]), fakeLookup), true);
  });

  it("compresses long pauses (>= 15 min) with a long-pause marker and short gaps (>= 2 min) without one", () => {
    const v1 = makeVisit({ segId: "liftA", kind: "lift", name: "Lift A", startedAt: BASE_TS, endedAt: BASE_TS + 8 * MIN });
    // 5-min short gap (queue)
    const v2 = makeVisit({ segId: "pisteB", kind: "piste", name: "Piste B", startedAt: BASE_TS + 13 * MIN, endedAt: BASE_TS + 20 * MIN });
    // 45-min lunch pause + spatial jump to liftC
    const v3 = makeVisit({ segId: "liftC", kind: "lift", name: "Lift C", startedAt: BASE_TS + 65 * MIN, endedAt: BASE_TS + 75 * MIN });

    const tl = buildDayReplay(makeDay([v1, v2, v3]), fakeLookup);
    assert.ok(tl);

    const pauses = tl.steps.filter((s) => s.kind === "pause");
    assert.equal(pauses.length, 2);
    assert.equal(pauses[0].isLong, false);
    assert.ok(pauses[0].durationSec <= 1.0);
    assert.equal(pauses[1].isLong, true);
    assert.equal(pauses[1].realGapMs, 45 * MIN);
    assert.ok(pauses[1].durationSec > 1.0 && pauses[1].durationSec <= 2.0);
    assert.equal(tl.longPauses.length, 1);

    // Spatial jump between pisteB end (1200,1000) and liftC start (1500,1100) creates a glide
    const glides = tl.steps.filter((s) => s.kind === "glide");
    assert.equal(glides.length, 1);
    assert.deepEqual(glides[0].from, { x: 1200, y: 1000 });
    assert.deepEqual(glides[0].to, { x: 1500, y: 1100 });
  });

  it("samples intro, active visits, pauses, glides, and outro accurately", () => {
    const v1 = makeVisit({ segId: "liftA", kind: "lift", name: "Lift A", startedAt: BASE_TS, endedAt: BASE_TS + 10 * MIN });
    const v2 = makeVisit({ segId: "liftC", kind: "lift", name: "Lift C", startedAt: BASE_TS + 50 * MIN, endedAt: BASE_TS + 60 * MIN });

    const tl = buildDayReplay(makeDay([v1, v2]), fakeLookup);
    assert.ok(tl);

    // Intro
    const sIntro = sampleDayReplay(tl, 0.5);
    assert.equal(sIntro.phase, "intro");
    assert.equal(sIntro.x, 1000);
    assert.equal(sIntro.y, 1000);
    assert.equal(sIntro.completedVisitCount, 0);

    // Mid first visit (liftA goes from y=1000 to y=500)
    const midV1 = (tl.visits[0].startSec + tl.visits[0].endSec) / 2;
    const sMid = sampleDayReplay(tl, midV1);
    assert.equal(sMid.phase, "active");
    assert.equal(sMid.activeVisit?.visit.segId, "liftA");
    assert.ok(Math.abs(sMid.y - 750) < 1);
    assert.ok(Math.abs(sMid.clockMs - (BASE_TS + 5 * MIN)) < 1000);

    // During long pause
    const pauseStep = tl.longPauses[0];
    const sPause = sampleDayReplay(tl, (pauseStep.startSec + pauseStep.endSec) / 2);
    assert.equal(sPause.activePause?.isLong, true);
    assert.equal(sPause.completedVisitCount, 1);

    // Outro
    const sOutro = sampleDayReplay(tl, tl.totalDurationSec);
    assert.equal(sOutro.phase, "outro");
    assert.equal(sOutro.finished, true);
    assert.equal(sOutro.completedVisitCount, 2);
    assert.equal(sOutro.x, 1500);
    assert.equal(sOutro.y, 450);
    assert.equal(tl.totalDurationSec, tl.activeEndSec + OUTRO_DURATION_SEC);
    assert.equal(tl.introEndSec, INTRO_DURATION_SEC);
  });

  it("works with real Isola 2000 official map traces", () => {
    const v1 = makeVisit({ segId: "w23079472", kind: "lift", name: "Mercantour", difficulty: null, aerialway: "gondola", startedAt: BASE_TS, endedAt: BASE_TS + 8 * MIN });
    const v2 = makeVisit({ segId: "w23100301", kind: "piste", name: "Coq", difficulty: "intermediate", startedAt: BASE_TS + 9 * MIN, endedAt: BASE_TS + 15 * MIN });
    const tl = buildDayReplay(makeDay([v1, v2]));
    assert.ok(tl);
    assert.equal(tl.visits.length, 2);
    assert.ok(tl.bounds.minX < tl.bounds.maxX);
    assert.ok(tl.bounds.minY < tl.bounds.maxY);
  });

  it("slices SVG trace paths and formats pause durations", () => {
    const trace: OfficialTracePoint[] = [
      [0, 0],
      [100, 0],
      [100, 100],
    ];
    const dHalf = sliceTraceToFraction(trace, [0, 100, 200], 0.5);
    assert.equal(dHalf, "M0.0 0.0 L100.0 0.0");
    const dQuarter = sliceTraceToFraction(trace, [0, 100, 200], 0.25);
    assert.equal(dQuarter, "M0.0 0.0 L50.0 0.0");

    assert.equal(formatPauseMinutes(45 * MIN), "45 min");
    assert.equal(formatPauseMinutes(75 * MIN), "1h15");
    assert.equal(formatPauseMinutes(60 * MIN), "1h");

    const vbFollow = computeFollowViewBox(1400, 700, 412 / 915);
    assert.ok(vbFollow.w > 0 && vbFollow.h > 0);
    const vbOver = computeOverviewViewBox({ minX: 1000, maxX: 1700, minY: 380, maxY: 1150 }, 412 / 915);
    assert.ok(vbOver.w >= 700);
  });
});
