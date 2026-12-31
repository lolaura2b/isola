import type { OfficialTracePoint } from "../data/official-map-traces.ts";
import {
  officialTrace,
  pointOnTrace,
  segmentProgress,
  traceFraction,
} from "./official-map-snap.ts";
import { project, unproject } from "./geo.ts";
import { pointAtAlong } from "./map-matcher.ts";
import { relatedSegmentIds, resort, segmentById } from "./network.ts";
import {
  gpsToOfficialPixel,
  OFFICIAL_MAP_HEIGHT,
  OFFICIAL_MAP_WIDTH,
} from "./official-map-warp.ts";
import type { OutingDay, OutingVisit, TracePoint } from "./outings.ts";

/** Gaps >= 15 min get a visible "Pause" bubble on the map. */
export const LONG_PAUSE_MS = 15 * 60 * 1000;
/** Gaps >= 2 min get a brief beat between visits. */
export const SHORT_PAUSE_MS = 2 * 60 * 1000;
/** Straight-line connector glide when trace endpoints are further apart than this (map px). */
export const GLIDE_MIN_PX = 14;
/** Glides longer than this (official-map px, ~800 m on the ground) hop instead of drawing a line. */
export const LONG_GLIDE_PX = 320;

/** Max distance (m) from a visit's segment for a day-trace point to belong to it. */
export const TRACE_MATCH_TOLERANCE_M = 38;
/** Fallback partial pistes keep at least this share of the segment. */
export const FALLBACK_MIN_SHARE = 0.15;

export const INTRO_DURATION_SEC = 1.8;
export const OUTRO_DURATION_SEC = 2.8;

/** Displayed replay speeds; ×1 sits in the middle of the slider. */
export const REPLAY_SPEED_STEPS = [0.25, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;
export const REPLAY_SPEED_DEFAULT_INDEX = 4;
/** Displayed ×1 plays at half the original animation pace (old ×0.5). */
export const REPLAY_SPEED_BASE = 0.5;
export const REPLAY_SPEED_MIN = REPLAY_SPEED_STEPS[0] * REPLAY_SPEED_BASE;
export const REPLAY_SPEED_MAX =
  REPLAY_SPEED_STEPS[REPLAY_SPEED_STEPS.length - 1] * REPLAY_SPEED_BASE;
export const REPLAY_SPEED_DEFAULT =
  REPLAY_SPEED_STEPS[REPLAY_SPEED_DEFAULT_INDEX] * REPLAY_SPEED_BASE;

export type ReplayPoint = { x: number; y: number };

export type ReplayBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

export type ReplayViewBox = {
  x: number;
  y: number;
  w: number;
  h: number;
};

/** How the animated portion of a visit was chosen. */
export type ReplayPortionSource = "trace" | "distance" | "full";

export type ReplayVisitStep = {
  kind: "visit";
  visit: OutingVisit;
  /** Portion of the drawn segment actually travelled, as travel fractions (0 = start). */
  fromFraction: number;
  toFraction: number;
  portionSource: ReplayPortionSource;
  trace: readonly OfficialTracePoint[];
  cumLengths: number[];
  totalLength: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  visitIndex: number;
};

export type ReplayPauseStep = {
  kind: "pause";
  x: number;
  y: number;
  startedAt: number;
  endedAt: number;
  realGapMs: number;
  isLong: boolean;
  startSec: number;
  endSec: number;
  durationSec: number;
};

export type ReplayGlideStep = {
  kind: "glide";
  from: ReplayPoint;
  to: ReplayPoint;
  startedAt: number;
  endedAt: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  /** Very long connector: the avatar hops across quickly and no line is drawn. */
  hop: boolean;
  /** Connection following the domain's pistes or links, when one is available. */
  path?: readonly OfficialTracePoint[];
};

export type ReplayStep = ReplayVisitStep | ReplayPauseStep | ReplayGlideStep;

export type DayReplayTimeline = {
  day: string;
  steps: ReplayStep[];
  visits: ReplayVisitStep[];
  longPauses: ReplayPauseStep[];
  introEndSec: number;
  activeEndSec: number;
  totalDurationSec: number;
  startedAt: number;
  endedAt: number;
  bounds: ReplayBounds;
  skippedVisits: number;
};

export type ReplaySample = {
  tSec: number;
  progress: number;
  phase: "intro" | "active" | "outro";
  phaseProgress: number;
  x: number;
  y: number;
  /** Unit direction vector of current movement (0, 0 when paused/intro/outro). */
  dirX: number;
  dirY: number;
  clockMs: number;
  activeStep: ReplayStep | null;
  activeVisit: ReplayVisitStep | null;
  activeVisitFraction: number;
  activePause: ReplayPauseStep | null;
  activeGlide: { step: ReplayGlideStep; fraction: number } | null;
  completedVisitCount: number;
  completedLongPauseCount: number;
  finished: boolean;
};

export type TraceLookup = (segId: string) => readonly OfficialTracePoint[] | null;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function traceCumLengths(trace: readonly OfficialTracePoint[]): number[] {
  const out = [0];
  for (let i = 1; i < trace.length; i++) {
    out.push(out[i - 1] + Math.hypot(trace[i][0] - trace[i - 1][0], trace[i][1] - trace[i - 1][1]));
  }
  return out;
}

function pointAndDirAtFraction(
  trace: readonly OfficialTracePoint[],
  cumLengths: readonly number[],
  fraction: number,
): { x: number; y: number; dirX: number; dirY: number } {
  if (trace.length === 0) return { x: 0, y: 0, dirX: 0, dirY: 0 };
  const f = clamp(fraction, 0, 1);
  const total = cumLengths[cumLengths.length - 1] || 0;
  if (total <= 0) return { x: trace[0][0], y: trace[0][1], dirX: 0, dirY: 0 };
  const target = f * total;
  let pt = { x: trace[trace.length - 1][0], y: trace[trace.length - 1][1] };
  let dx = 0;
  let dy = 0;

  for (let i = 1; i < trace.length; i++) {
    if (cumLengths[i] >= target) {
      const span = cumLengths[i] - cumLengths[i - 1];
      const t = span > 0 ? (target - cumLengths[i - 1]) / span : 0;
      const a = trace[i - 1];
      const b = trace[i];
      pt = { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
      dx = b[0] - a[0];
      dy = b[1] - a[1];
      break;
    }
  }

  // Smooth look-ahead direction using a point slightly ahead on the trace
  const aheadF = clamp(f + Math.min(0.08, 45 / Math.max(1, total)), 0, 1);
  if (aheadF > f + 0.001) {
    const aheadTarget = aheadF * total;
    for (let i = 1; i < trace.length; i++) {
      if (cumLengths[i] >= aheadTarget) {
        const span = cumLengths[i] - cumLengths[i - 1];
        const t = span > 0 ? (aheadTarget - cumLengths[i - 1]) / span : 0;
        const a = trace[i - 1];
        const b = trace[i];
        const ax = a[0] + (b[0] - a[0]) * t;
        const ay = a[1] + (b[1] - a[1]) * t;
        dx = ax - pt.x;
        dy = ay - pt.y;
        break;
      }
    }
  }

  const len = Math.hypot(dx, dy);
  return {
    x: pt.x,
    y: pt.y,
    dirX: len > 0.001 ? dx / len : 0,
    dirY: len > 0.001 ? dy / len : 0,
  };
}

export type VisitPortion = {
  from: number;
  to: number;
  source: ReplayPortionSource;
};

type TraceHit = { fraction: number; distanceM: number };

/** Segments a visit may have travelled: its own segment plus same-name pieces. */
function visitSegmentIds(visit: OutingVisit): string[] {
  const ids = relatedSegmentIds(visit.segId);
  return ids.includes(visit.segId) ? ids : [visit.segId, ...ids];
}

/** Progress of a projected day-trace point along a segment (0 = travel start). */
function hitOnSegment(segId: string, x: number, y: number): TraceHit | null {
  const seg = segmentById(segId);
  if (!seg || seg.coords.length < 2) return null;
  const ll = unproject(x, y);
  const hit = segmentProgress(seg, ll.lon, ll.lat);
  return { fraction: hit.fraction, distanceM: hit.distanceM };
}

/** Snap start/end to segment top/bottom only when within this distance (m). */
const END_SNAP_M = 60;
/** Max distance (m) for the previous/next segment endpoint to define a junction. */
const JUNCTION_TOL_M = 110;

function segmentLengthM(segId: string): number {
  const seg = segmentById(segId);
  if (!seg || seg.coords.length < 2) return 0;
  let len = 0;
  for (let i = 1; i < seg.coords.length; i++) {
    const a = project(seg.coords[i - 1][0], seg.coords[i - 1][1]);
    const b = project(seg.coords[i][0], seg.coords[i][1]);
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

function bestHit(visit: OutingVisit, pt: TracePoint): (TraceHit & { segId: string }) | null {
  let best: (TraceHit & { segId: string }) | null = null;
  for (const id of visitSegmentIds(visit)) {
    const h = hitOnSegment(id, pt[0], pt[1]);
    if (!h) continue;
    // Prefer the visit's own segment when distances are similar.
    const score = h.distanceM + (id === visit.segId ? 0 : 6);
    if (!best || score < best.distanceM + (best.segId === visit.segId ? 0 : 6)) {
      best = { ...h, segId: id };
    }
  }
  return best;
}

function projectedPointAtFraction(
  segId: string,
  fraction: number,
): { x: number; y: number } | null {
  const len = segmentLengthM(segId);
  if (!(len > 0)) return null;
  const pt = pointAtAlong(segId, clamp(fraction, 0, 1) * len);
  return pt ? { x: pt.x, y: pt.y } : null;
}

function snapStart(f: number, len: number): number {
  const c = clamp(f, 0, 1);
  return len > 0 && c * len <= END_SNAP_M ? 0 : c;
}

function snapEnd(f: number, len: number): number {
  const c = clamp(f, 0, 1);
  return len > 0 && (1 - c) * len <= END_SNAP_M ? 1 : c;
}

function fallbackPortionWithPrev(
  visit: OutingVisit,
  prevEnd: { x: number; y: number } | null,
): VisitPortion {
  if (visit.kind === "lift") return { from: 0, to: 1, source: "full" };
  const len = segmentLengthM(visit.segId);
  if (!(len > 0) || !(visit.distanceM > 0)) return { from: 0, to: 1, source: "full" };
  const share = clamp(visit.distanceM / len, FALLBACK_MIN_SHARE, 1);
  if (prevEnd) {
    const h = hitOnSegment(visit.segId, prevEnd.x, prevEnd.y);
    if (h && h.distanceM <= JUNCTION_TOL_M && h.fraction < 0.96) {
      const from = snapStart(h.fraction, len);
      const to = snapEnd(Math.min(1, Math.max(from + FALLBACK_MIN_SHARE, from + share)), len);
      return { from, to, source: "distance" };
    }
  }
  if (share >= 0.97) return { from: 0, to: 1, source: "full" };
  return { from: snapStart(1 - share, len), to: 1, source: "distance" };
}

function fallbackPortion(visit: OutingVisit): VisitPortion {
  if (visit.kind === "lift") return { from: 0, to: 1, source: "full" };
  const len = segmentLengthM(visit.segId);
  if (!(len > 0) || !(visit.distanceM > 0)) return { from: 0, to: 1, source: "full" };
  const share = clamp(visit.distanceM / len, FALLBACK_MIN_SHARE, 1);
  if (share >= 0.97) return { from: 0, to: 1, source: "full" };
  // Skiers more often join a piste mid-way and ride it to the bottom.
  return { from: snapStart(1 - share, len), to: 1, source: "distance" };
}

/**
 * Walks the day's GPS trace chronologically and assigns its points to the
 * visits in order, so each visit knows where it entered and left its segment.
 *
 * A piste visit starts where the trace actually enters it (the along-projection
 * of the first matched point, or the junction with the previous segment's end
 * when consistent) and ends symmetrically where the trace leaves it. Never goes
 * uphill on a piste, and only snaps to 0/1 when within ~60 m of top/bottom.
 */
export function computeVisitPortions(
  visits: readonly OutingVisit[],
  trace: readonly TracePoint[] | undefined,
): VisitPortion[] {
  const portions: VisitPortion[] = visits.map((v) =>
    v.kind === "lift" ? { from: 0, to: 1, source: "full" } : fallbackPortion(v),
  );
  if (!trace || trace.length === 0) return portions;

  const tol = TRACE_MATCH_TOLERANCE_M;
  let cursor = 0;
  let prevEnd: { x: number; y: number } | null = null;

  for (let vi = 0; vi < visits.length; vi++) {
    const visit = visits[vi];
    const next = visits[vi + 1];
    const next2 = visits[vi + 2];

    if (visit.kind === "lift") {
      // Lifts are ridden fully; just move the cursor past their points.
      let i = cursor;
      let seen = false;
      let misses = 0;
      let maxF = 0;
      let nextHits = 0;
      while (i < trace.length) {
        const h = bestHit(visit, trace[i]);
        if (h && h.distanceM <= tol) {
          // Past the top: the lift fraction drops while the skier goes down the
          // next piste, which may run close to the lift. Hand over there.
          if (seen && maxF > 0.85 && h.fraction < maxF - 0.03 && next) {
            const hn = bestHit(next, trace[i]);
            if (hn && hn.distanceM <= tol + 10 && hn.distanceM < h.distanceM + 25) break;
          }
          seen = true;
          misses = 0;
          nextHits = 0;
          maxF = Math.max(maxF, h.fraction);
        } else if (seen) {
          misses++;
          if (misses >= 2) break;
        } else if (next && next.segId !== visit.segId && next.name !== visit.name) {
          const hn = bestHit(next, trace[i]);
          if (hn && hn.distanceM <= tol) {
            nextHits++;
            if (nextHits >= 2) break;
          }
        }
        i++;
        if (!seen && i - cursor > 25) break;
      }
      if (seen) cursor = Math.max(cursor, Math.min(i, i - misses));
      prevEnd = projectedPointAtFraction(visit.segId, 1);
      continue;
    }

    // Find where this visit starts, without scanning past subsequent visits
    // (a short visit may have 0 points in a thinned trace).
    let start = -1;
    let nextHits = 0;
    const maxLook = Math.min(trace.length, cursor + 25);
    for (let i = cursor; i < maxLook; i++) {
      const h = bestHit(visit, trace[i]);
      if (h && h.distanceM <= tol) {
        start = i;
        break;
      }
      if (next && next.segId !== visit.segId && next.name !== visit.name) {
        const hn = bestHit(next, trace[i]);
        if (hn && hn.distanceM <= tol) {
          nextHits++;
          if (nextHits >= 2 || (hn.distanceM <= 18 && i > cursor)) break;
        }
      }
      if (next2 && next2.segId !== visit.segId && next2.name !== visit.name) {
        const hn2 = bestHit(next2, trace[i]);
        if (hn2 && hn2.distanceM <= 18) break;
      }
    }
    if (start < 0) {
      portions[vi] = fallbackPortionWithPrev(visit, prevEnd);
      prevEnd = projectedPointAtFraction(visit.segId, portions[vi].to);
      continue;
    }

    const hits: { fraction: number; segId: string; idx: number }[] = [];
    let misses = 0;
    let i = start;
    for (; i < trace.length; i++) {
      const h = bestHit(visit, trace[i]);
      const onIt = h != null && h.distanceM <= tol;
      if (onIt && h) {
        // Hand over to the next visit when the point is clearly on it and the
        // next visit is a different feature (shared bottoms at the front de neige).
        if (next && hits.length > 0 && next.segId !== visit.segId && next.name !== visit.name) {
          const hn = bestHit(next, trace[i]);
          if (hn && (hn.distanceM + 12 < h.distanceM || (hn.distanceM <= 10 && h.distanceM > 15))) {
            break;
          }
        }
        // Points that climb back up the piste (for example a lift running
        // beside it) do not belong to this descent: stop the visit there.
        if (hits.length >= 2) {
          const own =
            h.segId === visit.segId ? h : hitOnSegment(visit.segId, trace[i][0], trace[i][1]);
          const maxSoFar = Math.max(...hits.map((x) => x.fraction));
          const backM = own ? (maxSoFar - own.fraction) * segmentLengthM(visit.segId) : 0;
          if (backM > 60) break;
        }
        hits.push({ fraction: h.fraction, segId: h.segId, idx: i });
        misses = 0;
        continue;
      }
      misses++;
      if (misses >= 2) break;
    }
    if (hits.length === 0) {
      portions[vi] = fallbackPortionWithPrev(visit, prevEnd);
      prevEnd = projectedPointAtFraction(visit.segId, portions[vi].to);
      continue;
    }
    cursor = hits[hits.length - 1].idx + 1;

    // Always project matched points onto visit.segId so fractions match the
    // drawn official trace (never a shorter sibling branch's [0..1] scale).
    const ownSeg = visit.segId;
    const fractions: number[] = [];
    for (const h of hits) {
      if (h.segId === ownSeg) {
        fractions.push(h.fraction);
      } else {
        const own = hitOnSegment(ownSeg, trace[h.idx][0], trace[h.idx][1]);
        if (own) fractions.push(own.fraction);
      }
    }
    if (fractions.length === 0) {
      portions[vi] = fallbackPortionWithPrev(visit, prevEnd);
      prevEnd = projectedPointAtFraction(ownSeg, portions[vi].to);
      continue;
    }

    const len = segmentLengthM(ownSeg);
    const distShare = len > 0 && visit.distanceM > 0 ? clamp(visit.distanceM / len, 0, 1.5) : 0;

    // Junction with the previous segment's end, when it meets this piste.
    let junctionFrom: number | null = null;
    if (prevEnd) {
      const hp = hitOnSegment(ownSeg, prevEnd.x, prevEnd.y);
      if (hp && hp.distanceM <= JUNCTION_TOL_M && hp.fraction < 0.98) {
        junctionFrom = snapStart(hp.fraction, len);
      }
    }

    const firstIdx = hits[0].idx;
    const lastIdx = hits[hits.length - 1].idx;
    const prevStepM =
      firstIdx > 0
        ? Math.hypot(
            trace[firstIdx][0] - trace[firstIdx - 1][0],
            trace[firstIdx][1] - trace[firstIdx - 1][1],
          )
        : 0;
    const nextStepM =
      lastIdx + 1 < trace.length
        ? Math.hypot(
            trace[lastIdx + 1][0] - trace[lastIdx][0],
            trace[lastIdx + 1][1] - trace[lastIdx][1],
          )
        : 0;

    // Junction with the next segment: lift departure (fixed at 0) or next trace point.
    let junctionTo: number | null = null;
    if (next && next.kind === "lift") {
      const nextStart = projectedPointAtFraction(next.segId, 0);
      if (nextStart) {
        const hn = hitOnSegment(ownSeg, nextStart.x, nextStart.y);
        if (hn && hn.distanceM <= JUNCTION_TOL_M && hn.fraction > 0.02) {
          junctionTo = snapEnd(hn.fraction, len);
        }
      }
    } else if (lastIdx + 1 < trace.length) {
      const hn = hitOnSegment(ownSeg, trace[lastIdx + 1][0], trace[lastIdx + 1][1]);
      if (hn && hn.distanceM <= JUNCTION_TOL_M && hn.fraction > 0.02) {
        junctionTo = snapEnd(hn.fraction, len);
      }
    }

    if (hits.length === 1) {
      // Single matched trace point: anchor on the junction if consistent, else on the point.
      const f = fractions[0];
      const share = clamp(distShare || FALLBACK_MIN_SHARE, FALLBACK_MIN_SHARE, 1);
      let from: number;
      let to: number;
      if (
        junctionFrom != null &&
        junctionFrom <= f + 0.08 &&
        (f - junctionFrom) * len <= Math.max(150, prevStepM * 1.25)
      ) {
        from = junctionFrom;
        to = Math.min(1, Math.max(f, from + share));
        if (
          junctionTo != null &&
          junctionTo >= from &&
          Math.abs(junctionTo - to) * len <= Math.max(200, nextStepM * 1.25)
        ) {
          to = junctionTo;
        }
      } else if (
        junctionTo != null &&
        junctionTo >= f - 0.08 &&
        (junctionTo - f) * len <= Math.max(150, nextStepM * 1.25)
      ) {
        to = junctionTo;
        from = Math.max(0, Math.min(f, to - share));
      } else {
        from = Math.max(0, f - share * 0.25);
        to = Math.min(1, Math.max(f, from + share));
      }
      from = snapStart(from, len);
      to = snapEnd(Math.max(from, to), len);
      portions[vi] = { from, to, source: "trace" };
      prevEnd = projectedPointAtFraction(ownSeg, to);
      continue;
    }

    // Progress along a piste is always downhill (from <= to). Never reverse uphill.
    const firstF = fractions[0];
    const maxF = Math.max(firstF, ...fractions);
    let from = firstF;
    let to = maxF;

    // Consistent start: use prevEnd junction when it prevents a large uphill jump
    // or bridges a thinned-trace gap right at the entry.
    if (junctionFrom != null && junctionFrom <= to) {
      const gapM = (firstF - junctionFrom) * len;
      const uphillJumpM = (junctionFrom - firstF) * len;
      if (uphillJumpM > 200 || (gapM > 0 && gapM <= Math.max(180, prevStepM * 1.25))) {
        from = junctionFrom;
      }
    }
    // Symmetric end: extend to next junction only when bridging a thinned-trace gap.
    if (junctionTo != null && junctionTo >= to) {
      const gapM = (junctionTo - to) * len;
      if (gapM <= Math.max(180, nextStepM * 1.25)) {
        to = Math.max(from, junctionTo);
      }
    }

    from = snapStart(from, len);
    to = snapEnd(Math.max(from, to), len);

    if (to - from < 0.02) {
      const nudge = Math.max(0.04, Math.min(distShare || 0.04, 0.15));
      to = snapEnd(Math.min(1, from + nudge), len);
    }

    portions[vi] = { from, to, source: "trace" };
    prevEnd = projectedPointAtFraction(ownSeg, to);
  }

  // Keep consecutive piste entries consistent with the previous segment's exit
  // when they meet at a junction (never pulling an entry back to the top).
  for (let vi = 1; vi < visits.length; vi++) {
    const visit = visits[vi];
    const p = portions[vi];
    if (visit.kind === "lift" || !p) continue;
    const len = segmentLengthM(visit.segId);
    if (!(len > 0)) continue;
    const prev = visits[vi - 1];
    const pp = portions[vi - 1];
    const prevExit = projectedPointAtFraction(prev.segId, prev.kind === "lift" ? 1 : pp.to);
    const hp = prevExit ? hitOnSegment(visit.segId, prevExit.x, prevExit.y) : null;
    if (hp && hp.distanceM <= JUNCTION_TOL_M && hp.fraction < 0.97 && hp.fraction <= p.to) {
      const jFrom = snapStart(hp.fraction, len);
      if (Math.abs(jFrom - p.from) * len > 150 && p.from * len <= END_SNAP_M) {
        const share =
          visit.distanceM > 0 ? clamp(visit.distanceM / len, FALLBACK_MIN_SHARE, 1) : p.to - p.from;
        let to = p.to > jFrom + 0.04 ? p.to : Math.min(1, jFrom + share);
        if (to - jFrom < 0.04) to = Math.min(1, jFrom + 0.04);
        portions[vi] = { from: jFrom, to: snapEnd(to, len), source: p.source };
      }
    }
  }
  return portions;
}

/** Closest point to a target on the part of a segment from `from` to `to`. */
function closestAhead(
  segId: string,
  from: number,
  to: number,
  target: { x: number; y: number },
): { fraction: number; distanceM: number } | null {
  let best: { fraction: number; distanceM: number } | null = null;
  const len = segmentLengthM(segId);
  if (!(len > 0)) return null;
  const n = Math.max(10, Math.min(200, Math.ceil(((to - from) * len) / 20)));
  for (let k = 0; k <= n; k++) {
    const fraction = from + ((to - from) * k) / n;
    const pt = pointAtAlong(segId, fraction * len);
    if (!pt) continue;
    const distanceM = Math.hypot(pt.x - target.x, pt.y - target.y);
    if (!best || distanceM < best.distanceM) best = { fraction, distanceM };
  }
  return best;
}

/** First place, going downhill, where a piste meets the next piste. */
function crossingAhead(
  segId: string,
  from: number,
  nextId: string,
): { fraction: number; distanceM: number } | null {
  const len = segmentLengthM(segId);
  if (!(len > 0)) return null;
  const n = Math.max(10, Math.min(200, Math.ceil(((1 - from) * len) / 25)));
  let best: { fraction: number; distanceM: number } | null = null;
  let run: { fraction: number; distanceM: number } | null = null;
  for (let k = 1; k <= n; k++) {
    const fraction = from + ((1 - from) * k) / n;
    const pt = pointAtAlong(segId, fraction * len);
    if (!pt) continue;
    const h = hitOnSegment(nextId, pt.x, pt.y);
    if (!h) continue;
    if (h.distanceM <= 45 && h.fraction < 0.97) {
      if (!run || h.distanceM < run.distanceM) run = { fraction, distanceM: h.distanceM };
    } else if (run) {
      return run;
    }
    if (h.fraction < 0.97 && (!best || h.distanceM < best.distanceM))
      best = { fraction, distanceM: h.distanceM };
  }
  return run ?? best;
}

/** Cuts the drawn official trace to the travelled portion (travel direction kept). */
function sliceOfficialPortion(
  trace: readonly OfficialTracePoint[],
  fromF: number,
  toF: number,
): OfficialTracePoint[] {
  const lengths = traceCumLengths(trace);
  const total = lengths[lengths.length - 1] || 1;
  const lo = Math.min(fromF, toF);
  const hi = Math.max(fromF, toF);
  const a = pointOnTrace(trace, lo);
  const b = pointOnTrace(trace, hi);
  const out: OfficialTracePoint[] = [[a.x, a.y]];
  for (let i = 1; i < trace.length - 1; i++) {
    const f = lengths[i] / total;
    if (f > lo + 1e-6 && f < hi - 1e-6) out.push([trace[i][0], trace[i][1]]);
  }
  out.push([b.x, b.y]);
  if (out.length < 2) out.push([b.x, b.y]);
  return toF < fromF ? out.reverse() : out;
}

/** Nearest point on a drawn line, with its progress along that line. */
function nearestOnOfficial(
  trace: readonly OfficialTracePoint[],
  p: ReplayPoint,
  minF = 0,
): { fraction: number; distance: number; point: OfficialTracePoint } {
  const cum = traceCumLengths(trace);
  const total = cum[cum.length - 1] || 1;
  let best = { fraction: minF, distance: Infinity, point: trace[0] };
  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1];
    const b = trace[i];
    const len = cum[i] - cum[i - 1];
    if (cum[i] / total < minF) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    let u = l2 > 0 ? clamp(((p.x - a[0]) * dx + (p.y - a[1]) * dy) / l2, 0, 1) : 0;
    if (len > 0) u = Math.max(u, clamp((minF * total - cum[i - 1]) / len, 0, 1));
    const x = a[0] + dx * u;
    const y = a[1] + dy * u;
    const distance = Math.hypot(x - p.x, y - p.y);
    if (distance < best.distance)
      best = { fraction: (cum[i - 1] + len * u) / total, distance, point: [x, y] };
  }
  return best;
}

/**
 * A short drawn connection between two visits: the rest of the previous piste,
 * a link, or another piste leading directly to the next visit. Never uses a lift
 * and never climbs a piste.
 */
function connectionPath(
  prev: OutingVisit,
  next: OutingVisit,
  from: OfficialTracePoint,
  to: OfficialTracePoint,
  traceLookup: TraceLookup,
): OfficialTracePoint[] | null {
  const direct = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (direct < 30 || direct > LONG_GLIDE_PX) return null;
  let best: OfficialTracePoint[] | null = null;
  let bestCost = Infinity;
  const candidates = resort.segments.filter((s) => s.kind !== "lift");
  for (const seg of candidates) {
    let line = traceLookup(seg.id);
    if ((!line || line.length < 2) && seg.kind === "link" && traceLookup === officialTrace) {
      line = seg.coords.map(([lon, lat]) => {
        const p = gpsToOfficialPixel(lon, lat);
        return [p.x, p.y] as OfficialTracePoint;
      });
    }
    if (!line || line.length < 2) continue;
    const directions: (readonly OfficialTracePoint[])[] =
      seg.kind === "link" && seg.dir === "both" ? [line, [...line].reverse()] : [line];
    for (const dir of directions) {
      const a = nearestOnOfficial(dir, { x: from[0], y: from[1] });
      if (a.distance > 45) continue;
      const b = nearestOnOfficial(dir, { x: to[0], y: to[1] }, a.fraction);
      if (b.distance > 45 || b.fraction <= a.fraction) continue;
      const mid = sliceOfficialPortion(dir, a.fraction, b.fraction);
      const path: OfficialTracePoint[] = [[from[0], from[1]], ...mid, [to[0], to[1]]];
      const cum = traceCumLengths(path);
      const length = cum[cum.length - 1];
      if (length > direct * 1.6 + 30) continue;
      const cost =
        length +
        a.distance +
        b.distance -
        (seg.kind === "link" ? 20 : 0) -
        (seg.id === prev.segId || seg.id === next.segId ? 10 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = path;
      }
    }
  }
  return best;
}

function pxDist(a: readonly number[], b: readonly number[]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function officialOfTracePoint(p: TracePoint): OfficialTracePoint {
  const ll = unproject(p[0], p[1]);
  const q = gpsToOfficialPixel(ll.lon, ll.lat);
  return [q.x, q.y];
}

/**
 * A visit matched to a short piece of a piste, but covering more than that
 * piece is long, carried on along the connected piece of the same piste.
 * Returns the drawn line of that continuation, in travel direction.
 */
function sameNameContinuation(
  visit: OutingVisit,
  drawn: readonly OfficialTracePoint[],
  nextStart: OfficialTracePoint | null,
  traceLookup: TraceLookup,
): OfficialTracePoint[] | null {
  if (visit.kind !== "piste" || drawn.length < 2) return null;
  const ownLen = segmentLengthM(visit.segId);
  if (!(ownLen > 0) || !(visit.distanceM > ownLen * 1.15)) return null;
  const end = drawn[drawn.length - 1];
  let best: OfficialTracePoint[] | null = null;
  let bestGap = Infinity;
  for (const id of relatedSegmentIds(visit.segId)) {
    if (id === visit.segId) continue;
    const line = traceLookup(id);
    if (!line || line.length < 2) continue;
    const hit = nearestOnOfficial(line, { x: end[0], y: end[1] });
    if (hit.distance > 30 || hit.fraction > 0.97) continue;
    const tail = sliceOfficialPortion(line, hit.fraction, 1);
    // Only continue forward, away from the piece already drawn.
    const start = drawn[0];
    if (pxDist(tail[tail.length - 1], start) < pxDist(end, start)) continue;
    let cut = tail.length;
    if (nextStart) {
      // Stop where the next visit begins, if it begins along this continuation.
      let bi = -1;
      let bd = 60;
      for (let i = 1; i < tail.length; i++) {
        const dd = pxDist(tail[i], nextStart);
        if (dd < bd) {
          bd = dd;
          bi = i;
        }
      }
      if (bi > 0) cut = bi + 1;
    }
    const gap = nextStart ? pxDist(tail[cut - 1], nextStart) : 0;
    if (hit.distance < bestGap) {
      bestGap = hit.distance;
      best = tail.slice(1, cut);
    }
    void gap;
  }
  return best && best.length > 0 ? best : null;
}

/**
 * Day-trace points (official pixels) recorded between two moments, used to
 * draw a junction glide along the path actually followed.
 */
function traceBetween(
  trace: readonly TracePoint[] | undefined,
  from: OfficialTracePoint,
  to: OfficialTracePoint,
): OfficialTracePoint[] {
  if (!trace || trace.length < 3) return [];
  const pts = trace.map(officialOfTracePoint);
  // Points of the day's trace lying along the link, in the order recorded.
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len2 = dx * dx + dy * dy;
  if (len2 <= 0) return [];
  type Cand = { i: number; t: number; p: OfficialTracePoint };
  const cands: Cand[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const t = ((p[0] - from[0]) * dx + (p[1] - from[1]) * dy) / len2;
    if (t <= 0.08 || t >= 0.92) continue;
    const off = Math.hypot(p[0] - (from[0] + dx * t), p[1] - (from[1] + dy * t));
    if (off > 85) continue;
    cands.push({ i, t, p });
  }
  if (cands.length === 0) return [];
  // Keep the first run of consecutive trace points that advances along the link.
  let best: Cand[] = [];
  let run: Cand[] = [];
  for (const c of cands) {
    const prev = run[run.length - 1];
    if (prev && (c.i !== prev.i + 1 || c.t < prev.t - 0.05)) {
      if (run.length > best.length) best = run;
      run = [];
    }
    run.push(c);
  }
  if (run.length > best.length) best = run;
  return best.map((c) => c.p);
}

/** True when at least one visit in the day has an official map trace to animate. */
export function hasReplayableVisits(
  day: Pick<OutingDay, "visits">,
  traceLookup: TraceLookup = officialTrace,
): boolean {
  for (const v of day.visits) {
    const t = traceLookup(v.segId);
    if (t && t.length >= 2) return true;
  }
  return false;
}

/**
 * Builds an ordered fast-forward replay timeline on the official Isola 2000 plan.
 * Returns null if no visit has a drawn official trace.
 */
export function buildDayReplay(
  day: Pick<OutingDay, "day" | "visits" | "startedAt" | "endedAt" | "lastSeenAt"> &
    Partial<Pick<OutingDay, "trace">>,
  traceLookup: TraceLookup = officialTrace,
): DayReplayTimeline | null {
  const ordered = day.visits
    .map((visit, idx) => ({ visit, idx }))
    .sort(
      (a, b) =>
        a.visit.startedAt - b.visit.startedAt || a.visit.endedAt - b.visit.endedAt || a.idx - b.idx,
    );

  const valid: {
    oi: number;
    visit: OutingVisit;
    trace: readonly OfficialTracePoint[];
    cumLengths: number[];
    totalLength: number;
    fromFraction: number;
    toFraction: number;
    portionSource: ReplayPortionSource;
  }[] = [];
  let skippedVisits = 0;

  const portions = computeVisitPortions(
    ordered.map((o) => o.visit),
    day.trace,
  );

  // Lifts are always ridden from the bottom station to the top. Only the
  // beginning or the end of the day's recording may start or stop on a lift.
  for (let oi = 0; oi < ordered.length; oi++) {
    const visit = ordered[oi].visit;
    if (visit.kind !== "lift") continue;
    let from = 0;
    let to = 1;
    const len = segmentLengthM(visit.segId);
    if (oi === 0 && day.trace && day.trace.length > 0) {
      const h = hitOnSegment(visit.segId, day.trace[0][0], day.trace[0][1]);
      if (
        h &&
        h.distanceM <= TRACE_MATCH_TOLERANCE_M &&
        h.fraction * len > END_SNAP_M &&
        h.fraction < 0.95
      )
        from = h.fraction;
    }
    if (oi === ordered.length - 1 && day.trace && day.trace.length > 0) {
      const last = day.trace[day.trace.length - 1];
      const h = hitOnSegment(visit.segId, last[0], last[1]);
      if (
        h &&
        h.distanceM <= TRACE_MATCH_TOLERANCE_M &&
        (1 - h.fraction) * len > END_SNAP_M &&
        h.fraction > from + 0.04
      )
        to = h.fraction;
    }
    portions[oi] =
      from === 0 && to === 1 ? { from: 0, to: 1, source: "full" } : { from, to, source: "trace" };
  }

  // Outings saved without a detailed trace: reconstruct a continuous day from
  // the junctions between the recorded pistes and lift stations.
  if (!day.trace || day.trace.length === 0) {
    let prevEnd: { x: number; y: number } | null = null;
    for (let oi = 0; oi < ordered.length; oi++) {
      const visit = ordered[oi].visit;
      if (visit.kind === "lift") {
        prevEnd = projectedPointAtFraction(visit.segId, 1);
        continue;
      }
      const len = segmentLengthM(visit.segId);
      if (!(len > 0)) continue;
      const p = { ...portions[oi] };
      const next = ordered[oi + 1]?.visit;
      let changed = false;
      if (prevEnd) {
        const h = hitOnSegment(visit.segId, prevEnd.x, prevEnd.y);
        const current = projectedPointAtFraction(visit.segId, p.from);
        const currentD = current
          ? Math.hypot(current.x - prevEnd.x, current.y - prevEnd.y)
          : Infinity;
        if (h && h.distanceM <= JUNCTION_TOL_M && h.fraction < 0.97 && currentD > 120) {
          const from = snapStart(h.fraction, len);
          const share =
            visit.distanceM > 0
              ? clamp(visit.distanceM / len, FALLBACK_MIN_SHARE, 1)
              : p.to - p.from;
          p.from = from;
          p.to = snapEnd(Math.min(1, from + share), len);
          changed = true;
        }
      }
      if (next && next.kind !== "lift" && next.segId !== visit.segId) {
        const exit = projectedPointAtFraction(visit.segId, p.to);
        const np = portions[oi + 1];
        const entry = projectedPointAtFraction(next.segId, np.from);
        const d = exit && entry ? Math.hypot(exit.x - entry.x, exit.y - entry.y) : 0;
        const nextHit = exit ? hitOnSegment(next.segId, exit.x, exit.y) : null;
        if (d > 120 && (!nextHit || nextHit.distanceM > JUNCTION_TOL_M)) {
          const ahead = crossingAhead(visit.segId, p.from, next.segId);
          if (ahead && ahead.distanceM <= JUNCTION_TOL_M) {
            p.to = snapEnd(ahead.fraction, len);
            changed = true;
          }
        }
      }
      if (changed) {
        p.to = Math.max(p.from, p.to);
        portions[oi] = { ...p, source: "distance" };
      }
      prevEnd = projectedPointAtFraction(visit.segId, portions[oi].to);
    }
  }

  // Before boarding a lift, continue down the previous piste to the lift's
  // bottom station when that piste leads there.
  for (let oi = 0; oi + 1 < ordered.length; oi++) {
    const visit = ordered[oi].visit;
    const next = ordered[oi + 1].visit;
    if (visit.kind === "lift" || next.kind !== "lift") continue;
    const p = portions[oi];
    const bottom = projectedPointAtFraction(next.segId, 0);
    const exit = projectedPointAtFraction(visit.segId, p.to);
    const len = segmentLengthM(visit.segId);
    if (!bottom || !exit || !(len > 0)) continue;
    const d = Math.hypot(exit.x - bottom.x, exit.y - bottom.y);
    const c = closestAhead(visit.segId, p.to, 1, bottom);
    if (c && c.distanceM <= JUNCTION_TOL_M && d - c.distanceM > 60 && c.fraction > p.from) {
      portions[oi] = { ...p, to: Math.max(p.from, snapEnd(c.fraction, len)) };
    }
  }

  // Leaving a piste mid-way for the next one: end the drawn portion where the
  // next piste comes closest, instead of carrying on to the bottom and jumping.
  const trimmedTo: (number | null)[] = portions.map(() => null);
  for (let oi = 0; oi + 1 < ordered.length; oi++) {
    const visit = ordered[oi].visit;
    const next = ordered[oi + 1].visit;
    const p = portions[oi];
    const pn = portions[oi + 1];
    if (visit.kind === "lift" || !p || !pn || next.segId === visit.segId) continue;
    const full = traceLookup(visit.segId);
    const fullNext = traceLookup(next.segId);
    if (!full || !fullNext || full.length < 2 || fullNext.length < 2) continue;
    const a = traceFraction(visit.segId, p.from);
    const b = traceFraction(visit.segId, p.to);
    const here = pointOnTrace(
      sliceOfficialPortion(full, a, b).slice(-1)[0] === undefined ? full : full,
      0,
    );
    const endPt = pointOnTrace(full, b);
    const na = traceFraction(next.segId, pn.from);
    const nb = traceFraction(next.segId, pn.to);
    const nextPts = sliceOfficialPortion(fullNext, na, nb);
    const distToNext = (q: { x: number; y: number }) =>
      Math.min(...nextPts.map((r) => Math.hypot(r[0] - q.x, r[1] - q.y)));
    const gapEnd = distToNext(endPt);
    if (gapEnd <= 150) continue;
    const cum = traceCumLengths(full);
    const total = cum[cum.length - 1] || 1;
    let bestF = -1;
    let bestD = gapEnd;
    for (let k = 0; k <= 200; k++) {
      const f = a + ((b - a) * k) / 200;
      if (f <= a + 0.02) continue;
      const q = pointOnTrace(full, f);
      const dd = distToNext(q);
      if (dd < bestD) {
        bestD = dd;
        bestF = f;
      }
    }
    void here;
    void total;
    if (bestF > 0 && bestD <= 60 && gapEnd - bestD >= 100) trimmedTo[oi] = bestF;
  }

  for (let oi = 0; oi < ordered.length; oi++) {
    const { visit } = ordered[oi];
    const full = traceLookup(visit.segId);
    if ((!full || full.length < 2) && !segmentById(visit.segId)) {
      skippedVisits++;
      continue;
    }
    if (!full || full.length < 2) {
      const portion = portions[oi];
      valid.push({
        oi,
        visit,
        trace: [
          [0, 0],
          [0, 0],
        ],
        cumLengths: [0, 0],
        totalLength: 0,
        fromFraction: portion?.from ?? 0,
        toFraction: portion?.to ?? 1,
        portionSource: portion?.source ?? "full",
      });
      continue;
    }
    const portion = portions[oi];
    let trace: readonly OfficialTracePoint[] = full;
    let fromFraction = 0;
    let toFraction = 1;
    let portionSource: ReplayPortionSource = "full";
    if (portion && !(portion.from === 0 && portion.to === 1)) {
      // GPS progress -> position on the drawn official line.
      const a = traceFraction(visit.segId, portion.from);
      const b = trimmedTo[oi] ?? traceFraction(visit.segId, portion.to);
      if (Math.abs(b - a) > 0.01) {
        trace = sliceOfficialPortion(full, a, b);
        fromFraction = portion.from;
        toFraction = portion.to;
        portionSource = portion.source;
      }
    }
    const cumLengths = traceCumLengths(trace);
    const totalLength = cumLengths[cumLengths.length - 1] || 0;
    valid.push({
      oi,
      visit,
      trace,
      cumLengths,
      totalLength,
      fromFraction,
      toFraction,
      portionSource,
    });
  }

  // Remaining large gaps in outings without a trace: bring the two pistes
  // together where they meet on the official plan. Pistes only move downhill
  // within themselves; lifts keep their stations.
  if (!day.trace || day.trace.length === 0) {
    for (let k = 1; k < valid.length; k++) {
      const prev = valid[k - 1];
      const cur = valid[k];
      if (cur.oi !== prev.oi + 1) continue;
      const a = prev.trace[prev.trace.length - 1];
      const b = cur.trace[0];
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap <= 140) continue;
      const pf = traceLookup(prev.visit.segId);
      const cf = traceLookup(cur.visit.segId);
      if (!pf || !cf || pf.length < 2 || cf.length < 2) continue;

      let best = { d: gap, pFrom: prev.fromFraction, cFrom: cur.fromFraction, change: 0 };
      const samples = (
        segId: string,
        full: readonly OfficialTracePoint[],
        lo: number,
        hi: number,
      ) => {
        const out: { f: number; x: number; y: number }[] = [];
        for (let j = 0; j <= 60; j++) {
          const fr = lo + ((hi - lo) * j) / 60;
          const p = pointOnTrace(full, traceFraction(segId, fr));
          out.push({ f: fr, x: p.x, y: p.y });
        }
        return out;
      };
      if (cur.visit.kind !== "lift") {
        // Start the next piste where the previous segment reaches it.
        for (const c of samples(cur.visit.segId, cf, 0, Math.max(0, cur.toFraction - 0.04))) {
          const d = Math.hypot(a[0] - c.x, a[1] - c.y);
          if (d < best.d) best = { d, pFrom: prev.toFraction, cFrom: c.f, change: 2 };
        }
      }
      if (prev.visit.kind !== "lift") {
        for (const p of samples(prev.visit.segId, pf, Math.min(1, prev.fromFraction + 0.04), 1)) {
          const d = Math.hypot(p.x - b[0], p.y - b[1]);
          if (d < best.d) best = { d, pFrom: p.f, cFrom: cur.fromFraction, change: 1 };
          if (cur.visit.kind !== "lift") {
            const c = nearestOnOfficial(cf, { x: p.x, y: p.y });
            if (c.distance < best.d) {
              // Convert drawn progress back to progress along the segment.
              let lo = 0;
              let hi = 1;
              for (let n = 0; n < 20; n++) {
                const mid = (lo + hi) / 2;
                if (traceFraction(cur.visit.segId, mid) < c.fraction) lo = mid;
                else hi = mid;
              }
              const cfr = (lo + hi) / 2;
              if (cfr < cur.toFraction - 0.02)
                best = { d: c.distance, pFrom: p.f, cFrom: cfr, change: 3 };
            }
          }
        }
      }
      if (!best.change || best.d > 140) continue;
      if (best.change === 1 || best.change === 3) {
        const tr = sliceOfficialPortion(
          pf,
          traceFraction(prev.visit.segId, prev.fromFraction),
          traceFraction(prev.visit.segId, best.pFrom),
        );
        const cum = traceCumLengths(tr);
        valid[k - 1] = {
          ...prev,
          toFraction: best.pFrom,
          trace: tr,
          cumLengths: cum,
          totalLength: cum[cum.length - 1],
        };
      }
      if (best.change === 2 || best.change === 3) {
        const tr = sliceOfficialPortion(
          cf,
          traceFraction(cur.visit.segId, best.cFrom),
          traceFraction(cur.visit.segId, cur.toFraction),
        );
        const cum = traceCumLengths(tr);
        valid[k] = {
          ...cur,
          fromFraction: best.cFrom,
          trace: tr,
          cumLengths: cum,
          totalLength: cum[cum.length - 1],
        };
      }
    }
  }

  // A visit covering more than its own piece of piste continues on the
  // connected piece of the same piste.
  for (let k = 0; k < valid.length; k++) {
    const cur = valid[k];
    const next = valid[k + 1];
    const nextStart = next ? (next.trace[0] as OfficialTracePoint) : null;
    const extra = sameNameContinuation(cur.visit, cur.trace, nextStart, traceLookup);
    if (!extra) continue;
    const trace = [...cur.trace, ...extra];
    const cumLengths = traceCumLengths(trace);
    valid[k] = { ...cur, trace, cumLengths, totalLength: cumLengths[cumLengths.length - 1] || 0 };
  }

  // A visited piste with no drawn line on the official plan (e.g. Piste bleue)
  // is shown as the link between the drawn piste before and the one after,
  // so the avatar follows it instead of jumping across.
  for (let k = valid.length - 2; k >= 1; k--) {
    const mid = valid[k];
    if (traceLookup(mid.visit.segId)) continue;
    const prev = valid[k - 1];
    const next = valid[k + 1];
    if (mid.oi !== prev.oi + 1 || next.oi !== mid.oi + 1) continue;
    const a = prev.trace[prev.trace.length - 1];
    const b = next.trace[0];
    const link: OfficialTracePoint[] = [
      [a[0], a[1]],
      [b[0], b[1]],
    ];
    const cum = traceCumLengths(link);
    valid[k] = { ...mid, trace: link, cumLengths: cum, totalLength: cum[cum.length - 1] || 0 };
  }

  if (valid.length === 0) return null;

  const weights = valid.map(({ visit, totalLength }) => {
    const rawMs = Math.max(0, visit.endedAt - visit.startedAt);
    const fallbackMs = Math.max(60_000, totalLength * 350);
    const effectiveMs = rawMs > 0 ? rawMs : fallbackMs;
    return clamp(effectiveMs, 30_000, 25 * 60 * 1000);
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || 1;

  // Target active visit duration at 1x: ~30-35s for a full ski day, shorter for 1-3 visits
  const targetActiveSec = clamp(4.5 + valid.length * 2.5, 6.5, 32);
  const rawVisitDurs = weights.map((w) => clamp((w / totalWeight) * targetActiveSec, 1.4, 7.5));

  const steps: ReplayStep[] = [];
  const visits: ReplayVisitStep[] = [];
  const longPauses: ReplayPauseStep[] = [];

  let cursorSec = INTRO_DURATION_SEC;

  for (let i = 0; i < valid.length; i++) {
    const cur = valid[i];
    if (i > 0) {
      const prev = valid[i - 1];
      const prevEndPt = prev.trace[prev.trace.length - 1];
      const curStartPt = cur.trace[0];
      const gapMs = Math.max(0, cur.visit.startedAt - prev.visit.endedAt);

      if (gapMs >= LONG_PAUSE_MS) {
        const dur = 1.9;
        const pauseStep: ReplayPauseStep = {
          kind: "pause",
          x: prevEndPt[0],
          y: prevEndPt[1],
          startedAt: prev.visit.endedAt,
          endedAt: cur.visit.startedAt,
          realGapMs: gapMs,
          isLong: true,
          startSec: cursorSec,
          endSec: cursorSec + dur,
          durationSec: dur,
        };
        steps.push(pauseStep);
        longPauses.push(pauseStep);
        cursorSec += dur;
      } else if (gapMs >= SHORT_PAUSE_MS) {
        const dur = 0.55;
        steps.push({
          kind: "pause",
          x: prevEndPt[0],
          y: prevEndPt[1],
          startedAt: prev.visit.endedAt,
          endedAt: cur.visit.startedAt,
          realGapMs: gapMs,
          isLong: false,
          startSec: cursorSec,
          endSec: cursorSec + dur,
          durationSec: dur,
        });
        cursorSec += dur;
      }

      const pxDist = Math.hypot(curStartPt[0] - prevEndPt[0], curStartPt[1] - prevEndPt[1]);
      const boardingLift = cur.visit.kind === "lift" && prev.visit.kind !== "lift";
      if (pxDist >= GLIDE_MIN_PX || (boardingLift && pxDist > 1)) {
        const hop = pxDist > LONG_GLIDE_PX;
        let path = hop
          ? null
          : connectionPath(prev.visit, cur.visit, prevEndPt, curStartPt, traceLookup);
        if (!path && !hop && pxDist >= 40) {
          const via = traceBetween(day.trace, prevEndPt, curStartPt);
          if (via.length > 0) path = [prevEndPt, ...via, curStartPt];
        }
        const dur = hop
          ? 0.3
          : boardingLift
            ? clamp(pxDist / 180, 0.65, 1.2)
            : clamp(pxDist / 280, 0.35, 1.0);
        const glideStartTs = Math.max(
          prev.visit.endedAt,
          cur.visit.startedAt - Math.min(gapMs, 30_000),
        );
        steps.push({
          kind: "glide",
          from: { x: prevEndPt[0], y: prevEndPt[1] },
          to: { x: curStartPt[0], y: curStartPt[1] },
          startedAt: glideStartTs,
          endedAt: cur.visit.startedAt,
          startSec: cursorSec,
          endSec: cursorSec + dur,
          durationSec: dur,
          hop,
          ...(path ? { path } : {}),
        });
        cursorSec += dur;
      }
    }

    const dur = rawVisitDurs[i];
    const visitStep: ReplayVisitStep = {
      kind: "visit",
      visit: cur.visit,
      trace: cur.trace,
      cumLengths: cur.cumLengths,
      totalLength: cur.totalLength,
      startSec: cursorSec,
      endSec: cursorSec + dur,
      durationSec: dur,
      visitIndex: i,
      fromFraction: cur.fromFraction,
      toFraction: cur.toFraction,
      portionSource: cur.portionSource,
    };
    steps.push(visitStep);
    visits.push(visitStep);
    cursorSec += dur;
  }

  const activeEndSec = cursorSec;
  const totalDurationSec = activeEndSec + OUTRO_DURATION_SEC;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const v of visits) {
    for (const [x, y] of v.trace) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const bounds: ReplayBounds = {
    minX: clamp(minX, 0, OFFICIAL_MAP_WIDTH),
    maxX: clamp(maxX, 0, OFFICIAL_MAP_WIDTH),
    minY: clamp(minY, 0, OFFICIAL_MAP_HEIGHT),
    maxY: clamp(maxY, 0, OFFICIAL_MAP_HEIGHT),
  };

  const startedAt = visits[0].visit.startedAt;
  const endedAt = Math.max(
    visits[visits.length - 1].visit.endedAt,
    visits[visits.length - 1].visit.startedAt,
  );

  return {
    day: day.day,
    steps,
    visits,
    longPauses,
    introEndSec: INTRO_DURATION_SEC,
    activeEndSec,
    totalDurationSec,
    startedAt,
    endedAt,
    bounds,
    skippedVisits,
  };
}

/** Samples the replay state at elapsed replay time tSec (in 0 .. timeline.totalDurationSec). */
export function sampleDayReplay(timeline: DayReplayTimeline, tSecRaw: number): ReplaySample {
  const tSec = clamp(tSecRaw, 0, timeline.totalDurationSec);
  const progress = timeline.totalDurationSec > 0 ? tSec / timeline.totalDurationSec : 1;
  const firstPt = timeline.visits[0].trace[0];
  const lastVisit = timeline.visits[timeline.visits.length - 1];
  const lastPt = lastVisit.trace[lastVisit.trace.length - 1];

  if (tSec < timeline.introEndSec) {
    return {
      tSec,
      progress,
      phase: "intro",
      phaseProgress: timeline.introEndSec > 0 ? tSec / timeline.introEndSec : 1,
      x: firstPt[0],
      y: firstPt[1],
      dirX: 0,
      dirY: 0,
      clockMs: timeline.startedAt,
      activeStep: null,
      activeVisit: timeline.visits[0],
      activeVisitFraction: 0,
      activePause: null,
      activeGlide: null,
      completedVisitCount: 0,
      completedLongPauseCount: 0,
      finished: false,
    };
  }

  if (tSec >= timeline.activeEndSec) {
    const outroSpan = timeline.totalDurationSec - timeline.activeEndSec;
    const outroProgress =
      outroSpan > 0 ? clamp((tSec - timeline.activeEndSec) / outroSpan, 0, 1) : 1;
    return {
      tSec,
      progress,
      phase: "outro",
      phaseProgress: outroProgress,
      x: lastPt[0],
      y: lastPt[1],
      dirX: 0,
      dirY: 0,
      clockMs: timeline.endedAt,
      activeStep: null,
      activeVisit: null,
      activeVisitFraction: 1,
      activePause: null,
      activeGlide: null,
      completedVisitCount: timeline.visits.length,
      completedLongPauseCount: timeline.longPauses.length,
      finished: tSec >= timeline.totalDurationSec,
    };
  }

  let completedVisitCount = 0;
  let completedLongPauseCount = 0;
  let activeStep: ReplayStep = timeline.steps[timeline.steps.length - 1];

  for (const step of timeline.steps) {
    if (tSec >= step.endSec) {
      if (step.kind === "visit") completedVisitCount++;
      else if (step.kind === "pause" && step.isLong) completedLongPauseCount++;
      continue;
    }
    activeStep = step;
    break;
  }

  const localF =
    activeStep.durationSec > 0
      ? clamp((tSec - activeStep.startSec) / activeStep.durationSec, 0, 1)
      : 1;

  if (activeStep.kind === "visit") {
    const res = pointAndDirAtFraction(activeStep.trace, activeStep.cumLengths, localF);
    const clockMs =
      activeStep.visit.startedAt + (activeStep.visit.endedAt - activeStep.visit.startedAt) * localF;
    return {
      tSec,
      progress,
      phase: "active",
      phaseProgress:
        (tSec - timeline.introEndSec) /
        Math.max(0.001, timeline.activeEndSec - timeline.introEndSec),
      x: res.x,
      y: res.y,
      dirX: res.dirX,
      dirY: res.dirY,
      clockMs,
      activeStep,
      activeVisit: activeStep,
      activeVisitFraction: localF,
      activePause: null,
      activeGlide: null,
      completedVisitCount,
      completedLongPauseCount,
      finished: false,
    };
  }

  if (activeStep.kind === "pause") {
    const clockMs = activeStep.startedAt + (activeStep.endedAt - activeStep.startedAt) * localF;
    return {
      tSec,
      progress,
      phase: "active",
      phaseProgress:
        (tSec - timeline.introEndSec) /
        Math.max(0.001, timeline.activeEndSec - timeline.introEndSec),
      x: activeStep.x,
      y: activeStep.y,
      dirX: 0,
      dirY: 0,
      clockMs,
      activeStep,
      activeVisit: null,
      activeVisitFraction: 0,
      activePause: activeStep,
      activeGlide: null,
      completedVisitCount,
      completedLongPauseCount,
      finished: false,
    };
  }

  const dx = activeStep.to.x - activeStep.from.x;
  const dy = activeStep.to.y - activeStep.from.y;
  const dist = Math.hypot(dx, dy) || 1;
  let x = activeStep.from.x + dx * localF;
  let y = activeStep.from.y + dy * localF;
  let glideDirX = dx / dist;
  let glideDirY = dy / dist;
  if (activeStep.path && activeStep.path.length >= 2) {
    const p = pointAndDirAtFraction(activeStep.path, traceCumLengths(activeStep.path), localF);
    x = p.x;
    y = p.y;
    glideDirX = p.dirX;
    glideDirY = p.dirY;
  }
  const clockMs = activeStep.startedAt + (activeStep.endedAt - activeStep.startedAt) * localF;
  return {
    tSec,
    progress,
    phase: "active",
    phaseProgress:
      (tSec - timeline.introEndSec) / Math.max(0.001, timeline.activeEndSec - timeline.introEndSec),
    x,
    y,
    dirX: glideDirX,
    dirY: glideDirY,
    clockMs,
    activeStep,
    activeVisit: null,
    activeVisitFraction: 0,
    activePause: null,
    activeGlide: { step: activeStep, fraction: localF },
    completedVisitCount,
    completedLongPauseCount,
    finished: false,
  };
}

/** SVG path "M... L..." for an entire official trace. */
export function fullTracePath(trace: readonly OfficialTracePoint[]): string {
  if (trace.length === 0) return "";
  let d = `M${trace[0][0].toFixed(1)} ${trace[0][1].toFixed(1)}`;
  for (let i = 1; i < trace.length; i++) {
    d += ` L${trace[i][0].toFixed(1)} ${trace[i][1].toFixed(1)}`;
  }
  return d;
}

/** SVG path "M... L..." from the start of a trace up to the given fraction (0..1). */
export function sliceTraceToFraction(
  trace: readonly OfficialTracePoint[],
  cumLengths: readonly number[],
  fraction: number,
): string {
  if (trace.length === 0) return "";
  const f = clamp(fraction, 0, 1);
  if (f <= 0) return `M${trace[0][0].toFixed(1)} ${trace[0][1].toFixed(1)}`;
  if (f >= 1) return fullTracePath(trace);

  const total = cumLengths[cumLengths.length - 1] || 0;
  const target = f * total;
  let d = `M${trace[0][0].toFixed(1)} ${trace[0][1].toFixed(1)}`;
  for (let i = 1; i < trace.length; i++) {
    if (cumLengths[i] < target) {
      d += ` L${trace[i][0].toFixed(1)} ${trace[i][1].toFixed(1)}`;
    } else {
      const span = cumLengths[i] - cumLengths[i - 1];
      const t = span > 0 ? (target - cumLengths[i - 1]) / span : 0;
      const x = trace[i - 1][0] + (trace[i][0] - trace[i - 1][0]) * t;
      const y = trace[i - 1][1] + (trace[i][1] - trace[i - 1][1]) * t;
      d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      break;
    }
  }
  return d;
}

/**
 * Computes an overview SVG viewBox framing the day's entire path with comfortable padding.
 * When `forEndCard` is true, nudges the day's path slightly upward so the end summary card
 * sits below it without covering the trails.
 */
export function computeOverviewViewBox(
  bounds: ReplayBounds,
  aspect: number,
  forEndCard = false,
): ReplayViewBox {
  const safeAspect = clamp(aspect, 0.3, 3.5);
  const rawW = Math.max(240, bounds.maxX - bounds.minX);
  const rawH = Math.max(240, bounds.maxY - bounds.minY);
  const padX = Math.max(130, rawW * 0.24);
  const padY = Math.max(130, rawH * 0.28);

  const targetW = Math.min(OFFICIAL_MAP_WIDTH, rawW + padX * 2);
  const targetH = Math.min(OFFICIAL_MAP_HEIGHT, rawH + padY * 2);

  let w: number;
  let h: number;
  if (targetW / targetH > safeAspect) {
    w = targetW;
    h = w / safeAspect;
  } else {
    h = targetH;
    w = h * safeAspect;
  }

  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  // Positive cyOffset shifts the camera down, which moves the drawn path higher in the viewport
  const cyOffset = h * (forEndCard ? 0.13 : 0.04);

  let x = cx - w / 2;
  let y = cy + cyOffset - h / 2;

  if (w < OFFICIAL_MAP_WIDTH) {
    x = clamp(x, 0, OFFICIAL_MAP_WIDTH - w);
  } else {
    x = (OFFICIAL_MAP_WIDTH - w) / 2;
  }
  if (h < OFFICIAL_MAP_HEIGHT) {
    y = clamp(y, 0, OFFICIAL_MAP_HEIGHT - h);
  } else {
    y = (OFFICIAL_MAP_HEIGHT - h) / 2;
  }

  return { x, y, w, h };
}

export type FollowZoomMode = "piste" | "lift" | "pause" | "glide";

/**
 * Computes the zoomed-in follow camera viewBox centered around (px, py) with:
 * - gentle zoom-in on pistes, gentle zoom-out on lifts;
 * - slight look-ahead in the movement direction (dirX, dirY).
 */
export function computeFollowViewBox(
  px: number,
  py: number,
  aspect: number,
  opts: {
    mode?: FollowZoomMode;
    dirX?: number;
    dirY?: number;
    bottomBiasRatio?: number;
  } = {},
): ReplayViewBox {
  const safeAspect = clamp(aspect, 0.3, 3.5);
  const mode = opts.mode ?? "piste";
  const isPortrait = safeAspect < 0.85;

  // Dynamic zoom: closer on pistes to feel the turns, slightly wider on lifts to enjoy the climb
  let h: number;
  if (isPortrait) {
    h = mode === "lift" ? 940 : mode === "glide" ? 880 : mode === "pause" ? 780 : 730;
  } else {
    h = mode === "lift" ? 740 : mode === "glide" ? 700 : mode === "pause" ? 620 : 580;
  }
  const w = h * safeAspect;

  // Slight look-ahead in movement direction
  const lookDist = mode === "piste" ? 42 : mode === "lift" ? 50 : mode === "glide" ? 36 : 0;
  const targetX = px + (opts.dirX ?? 0) * lookDist;
  const targetY = py + (opts.dirY ?? 0) * lookDist;
  const bottomBiasRatio = opts.bottomBiasRatio ?? 0.065;

  let x = targetX - w / 2;
  let y = targetY + h * bottomBiasRatio - h / 2;

  if (w < OFFICIAL_MAP_WIDTH) {
    x = clamp(x, 0, OFFICIAL_MAP_WIDTH - w);
  } else {
    x = (OFFICIAL_MAP_WIDTH - w) / 2;
  }
  if (h < OFFICIAL_MAP_HEIGHT) {
    y = clamp(y, 0, OFFICIAL_MAP_HEIGHT - h);
  } else {
    y = (OFFICIAL_MAP_HEIGHT - h) / 2;
  }

  return { x, y, w, h };
}

/** Human-friendly French duration label for a long pause bubble ("45 min", "1h15"). */
export function formatPauseMinutes(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60_000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}
