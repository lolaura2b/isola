import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OfficialTracePoint } from "../data/official-map-traces.ts";
import {
  buildDayReplay,
  type ReplayVisitStep,
  computeFollowViewBox,
  computeOverviewViewBox,
  formatPauseMinutes,
  hasReplayableVisits,
  INTRO_DURATION_SEC,
  OUTRO_DURATION_SEC,
  sampleDayReplay,
  sliceTraceToFraction,
} from "./day-replay.ts";
import type { OutingDay, OutingVisit, TracePoint } from "./outings.ts";
import { officialTrace } from "./official-map-snap.ts";
import { segmentById } from "./network.ts";
import { project } from "./geo.ts";

const MIN = 60_000;
const BASE_TS = Date.UTC(2026, 11, 30, 8, 30, 0); // 09:30 Europe/Paris

function makeVisit(
  partial: Partial<OutingVisit> & { segId: string; startedAt: number; endedAt: number },
): OutingVisit {
  return {
    kind: "piste",
    name: "Test",
    difficulty: "easy",
    aerialway: null,
    distanceM: 1200,
    ...partial,
  };
}

function makeDay(
  visits: OutingVisit[],
): Pick<OutingDay, "day" | "visits" | "startedAt" | "endedAt" | "lastSeenAt"> {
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
    const v1 = makeVisit({
      segId: "liftA",
      kind: "lift",
      name: "Mercantour",
      difficulty: null,
      aerialway: "gondola",
      startedAt: BASE_TS,
      endedAt: BASE_TS + 8 * MIN,
    });
    const v2 = makeVisit({
      segId: "pisteB",
      kind: "piste",
      name: "Coq",
      difficulty: "intermediate",
      startedAt: BASE_TS + 8 * MIN + 30_000,
      endedAt: BASE_TS + 14 * MIN,
    });

    const tl = buildDayReplay(makeDay([v2, v1]), fakeLookup);
    assert.ok(tl);
    assert.equal(tl.visits.length, 2);
    assert.equal(tl.visits[0].visit.segId, "liftA");
    assert.equal(tl.visits[1].visit.segId, "pisteB");
    assert.equal(tl.skippedVisits, 0);
  });

  it("skips visits with missing official traces gracefully", () => {
    const v1 = makeVisit({
      segId: "liftA",
      kind: "lift",
      name: "Mercantour",
      startedAt: BASE_TS,
      endedAt: BASE_TS + 6 * MIN,
    });
    const missing = makeVisit({
      segId: "w_unknown_999",
      kind: "piste",
      name: "Hors-piste",
      startedAt: BASE_TS + 7 * MIN,
      endedAt: BASE_TS + 11 * MIN,
    });
    const v2 = makeVisit({
      segId: "pisteB",
      kind: "piste",
      name: "Coq",
      startedAt: BASE_TS + 12 * MIN,
      endedAt: BASE_TS + 18 * MIN,
    });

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
    const v1 = makeVisit({
      segId: "liftA",
      kind: "lift",
      name: "Lift A",
      startedAt: BASE_TS,
      endedAt: BASE_TS + 8 * MIN,
    });
    // 5-min short gap (queue)
    const v2 = makeVisit({
      segId: "pisteB",
      kind: "piste",
      name: "Piste B",
      startedAt: BASE_TS + 13 * MIN,
      endedAt: BASE_TS + 20 * MIN,
    });
    // 45-min lunch pause + spatial jump to liftC
    const v3 = makeVisit({
      segId: "liftC",
      kind: "lift",
      name: "Lift C",
      startedAt: BASE_TS + 65 * MIN,
      endedAt: BASE_TS + 75 * MIN,
    });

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
    const v1 = makeVisit({
      segId: "liftA",
      kind: "lift",
      name: "Lift A",
      startedAt: BASE_TS,
      endedAt: BASE_TS + 10 * MIN,
    });
    const v2 = makeVisit({
      segId: "liftC",
      kind: "lift",
      name: "Lift C",
      startedAt: BASE_TS + 50 * MIN,
      endedAt: BASE_TS + 60 * MIN,
    });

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
    const v1 = makeVisit({
      segId: "w23079472",
      kind: "lift",
      name: "Mercantour",
      difficulty: null,
      aerialway: "gondola",
      startedAt: BASE_TS,
      endedAt: BASE_TS + 8 * MIN,
    });
    const v2 = makeVisit({
      segId: "w23100301",
      kind: "piste",
      name: "Coq",
      difficulty: "intermediate",
      startedAt: BASE_TS + 9 * MIN,
      endedAt: BASE_TS + 15 * MIN,
    });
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
    const vbOver = computeOverviewViewBox(
      { minX: 1000, maxX: 1700, minY: 380, maxY: 1150 },
      412 / 915,
    );
    assert.ok(vbOver.w >= 700);
  });

  describe("day replay: only the portion actually skied", () => {
    const MERCANTOUR = "w23079472";
    const SAPINS = "w23100320";
    const CHAMOIS = "w23100298";
    const COMBE_GROSSE = "w23079473";
    const SIERRA = "w31348620";
    const MARMOTTES = "w23078834";
    const ECUREUIL = "w23100383";

    type XY = { x: number; y: number };
    const geom = (id: string): XY[] => segmentById(id)!.coords.map((c) => project(c[0], c[1]));
    const lengthOf = (id: string) => {
      const p = geom(id);
      let l = 0;
      for (let i = 1; i < p.length; i++) l += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
      return l;
    };
    const at = (id: string, f: number): XY => {
      const p = geom(id);
      const cum = [0];
      for (let i = 1; i < p.length; i++)
        cum.push(cum[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
      const t = f * cum[cum.length - 1];
      for (let i = 1; i < p.length; i++) {
        if (cum[i] >= t) {
          const s = cum[i] - cum[i - 1];
          const u = s > 0 ? (t - cum[i - 1]) / s : 0;
          return {
            x: p[i - 1].x + (p[i].x - p[i - 1].x) * u,
            y: p[i - 1].y + (p[i].y - p[i - 1].y) * u,
          };
        }
      }
      return p[p.length - 1];
    };
    let seed = 11;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const sample = (id: string, f0: number, f1: number): XY[] => {
      const n = Math.max(1, Math.round((Math.abs(f1 - f0) * lengthOf(id)) / 30));
      const out: XY[] = [];
      for (let k = 0; k <= n; k++) {
        const q = at(id, f0 + ((f1 - f0) * k) / n);
        out.push({ x: q.x + (rnd() - 0.5) * 8, y: q.y + (rnd() - 0.5) * 8 });
      }
      return out;
    };
    /** Same recording rules as the app: >= 30 m between points, halved when too long. */
    const record = (pts: XY[], max = 360): TracePoint[] => {
      let t: TracePoint[] = [];
      for (const p of pts) {
        const x = Math.round(p.x);
        const y = Math.round(p.y);
        const last = t[t.length - 1];
        if (last && Math.hypot(last[0] - x, last[1] - y) < 30) continue;
        t.push([x, y]);
      }
      while (t.length > max) t = t.filter((q, i) => i % 2 === 0 || i === t.length - 1);
      return t;
    };
    const visit = (
      segId: string,
      kind: "piste" | "lift",
      startMin: number,
      endMin: number,
      distanceM: number,
    ): OutingVisit => {
      const seg = segmentById(segId)!;
      return {
        segId,
        kind,
        name: seg.name,
        difficulty: seg.difficulty,
        aerialway: seg.aerialway,
        startedAt: BASE_TS + startMin * MIN,
        endedAt: BASE_TS + endMin * MIN,
        distanceM,
      };
    };

    // Mercantour, Sapins down to Chamois, Chamois joined at 60% down to the bottom,
    // Combe Grosse up, Sierra down.
    const joinedVisits = () => [
      visit(MERCANTOUR, "lift", 0, 8, 1500),
      visit(SAPINS, "piste", 9, 13, 850),
      visit(CHAMOIS, "piste", 13, 18, 0.4 * lengthOf(CHAMOIS)),
      visit(COMBE_GROSSE, "lift", 19, 25, 1100),
      visit(SIERRA, "piste", 26, 33, 1800),
    ];
    const joinedPts = () => [
      ...sample(MERCANTOUR, 0, 1),
      ...sample(SAPINS, 0, 1),
      ...sample(CHAMOIS, 0.6, 1).slice(1),
      ...sample(COMBE_GROSSE, 0, 1).slice(1),
      ...sample(SIERRA, 0, 1).slice(1),
    ];
    const dayWith = (visits: OutingVisit[], trace?: TracePoint[]) => ({
      ...makeDay(visits),
      ...(trace ? { trace } : {}),
    });
    const drawnLength = (t: readonly (readonly [number, number])[]) => {
      let l = 0;
      for (let i = 1; i < t.length; i++)
        l += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]);
      return l;
    };

    for (const max of [360, 60, 30]) {
      it("animates only the last 40% of a piste joined at 60% (trace max " + max + ")", () => {
        const tl = buildDayReplay(dayWith(joinedVisits(), record(joinedPts(), max)));
        assert.ok(tl);
        const chamois = tl.visits.find((s) => s.visit.segId === CHAMOIS)!;
        assert.equal(chamois.portionSource, "trace");
        assert.ok(Math.abs(chamois.fromFraction - 0.6) < 0.05, "entry " + chamois.fromFraction);
        assert.equal(chamois.toFraction, 1);
        const full = officialTrace(CHAMOIS)!;
        const ratio = drawnLength(chamois.trace) / drawnLength(full);
        assert.ok(ratio > 0.33 && ratio < 0.47, "drawn share " + ratio);
        // Starts where Sapins meets Chamois, not at the top of Chamois.
        const top = full[0];
        assert.ok(Math.hypot(chamois.trace[0][0] - top[0], chamois.trace[0][1] - top[1]) > 200);
        // Full pistes stay full when the trace reaches within 60 m of the top.
        for (const id of [SAPINS, SIERRA]) {
          const s: ReplayVisitStep = tl!.visits.find((x) => x.visit.segId === id)!;
          if (max >= 360) assert.equal(s.fromFraction, 0, id);
          else assert.ok(s.fromFraction <= 0.2, id + " entry " + s.fromFraction);
          assert.equal(s.toFraction, 1, id);
        }
        // Glides connect the real exit and entry points: all short.
        for (const s of tl.steps) {
          if (s.kind !== "glide") continue;
          assert.ok(Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) < 260);
          assert.equal(s.hop, false);
        }
      });
    }

    it("keeps a piste left mid-way from its top to the exit point", () => {
      const visits = [
        visit(MERCANTOUR, "lift", 0, 8, 1500),
        visit(CHAMOIS, "piste", 9, 14, 0.47 * lengthOf(CHAMOIS)),
        visit(MARMOTTES, "lift", 14, 18, 600),
        visit(ECUREUIL, "piste", 18, 22, 700),
      ];
      const pts = [
        ...sample(MERCANTOUR, 0, 1),
        ...sample(CHAMOIS, 0, 0.47).slice(1),
        ...sample(MARMOTTES, 0, 1).slice(1),
        ...sample(ECUREUIL, 0, 1).slice(1),
      ];
      const tl = buildDayReplay(dayWith(visits, record(pts)))!;
      const chamois = tl.visits.find((s) => s.visit.segId === CHAMOIS)!;
      assert.equal(chamois.portionSource, "trace");
      assert.equal(chamois.fromFraction, 0);
      assert.ok(Math.abs(chamois.toFraction - 0.47) < 0.06, "exit " + chamois.toFraction);
    });

    it("falls back to the trailing portion from distanceM when there is no trace", () => {
      const tl = buildDayReplay(dayWith(joinedVisits()))!;
      const chamois = tl.visits.find((s) => s.visit.segId === CHAMOIS)!;
      assert.equal(chamois.portionSource, "distance");
      // The junction with Sapins on Chamois is slightly below the distance estimate.
      assert.ok(Math.abs(chamois.fromFraction - 0.66) < 0.03, "entry " + chamois.fromFraction);
      assert.equal(chamois.toFraction, 1);
      const sapins = tl.visits.find((s) => s.visit.segId === SAPINS)!;
      assert.equal(sapins.fromFraction, 0);
      assert.equal(sapins.toFraction, 1);
    });

    it("clamps the fallback portion to at least 15% of the piste", () => {
      const visits = [visit(CHAMOIS, "piste", 0, 2, 50)];
      const tl = buildDayReplay(dayWith(visits, []))!;
      assert.equal(tl.visits[0].portionSource, "distance");
      assert.ok(Math.abs(tl.visits[0].fromFraction - 0.85) < 0.01);
    });

    it("always animates lifts in full", () => {
      const visits = [visit(MERCANTOUR, "lift", 0, 8, 300), visit(SAPINS, "piste", 9, 13, 850)];
      for (const trace of [
        undefined,
        record([...sample(MERCANTOUR, 0.5, 1), ...sample(SAPINS, 0, 1)]),
      ]) {
        const tl = buildDayReplay(dayWith(visits, trace))!;
        const lift = tl.visits[0];
        assert.equal(lift.visit.kind, "lift");
        if (trace) {
          // Recording started half-way up the lift: only the first lift may start there.
          assert.ok(
            Math.abs(lift.fromFraction - 0.5) < 0.03,
            "first lift entry " + lift.fromFraction,
          );
        } else {
          assert.equal(lift.fromFraction, 0);
          assert.equal(lift.trace.length, officialTrace(MERCANTOUR)!.length);
        }
        assert.equal(lift.toFraction, 1);
      }
    });

    it("hops instead of drawing a very long glide", () => {
      const visits = [
        visit(MERCANTOUR, "lift", 0, 8, 1500),
        visit("w23082026", "lift", 9, 15, 1100), // Méné, far from Mercantour top
      ];
      const tl = buildDayReplay(dayWith(visits))!;
      const glides = tl.steps.filter((s) => s.kind === "glide");
      assert.ok(glides.length >= 1);
      assert.ok(glides.some((g) => g.kind === "glide" && g.hop));
    });
  });
});
