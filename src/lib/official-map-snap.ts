import {
  OFFICIAL_MAP_JUNCTIONS,
  OFFICIAL_MAP_TRACES,
  type OfficialTracePoint,
} from "../data/official-map-traces.ts";
import { locateSkierOnDomain } from "./friend-status.ts";
import { project } from "./geo.ts";
import { relatedSegmentIds, resort, type Segment } from "./network.ts";
import { gpsToOfficialPixel, type OfficialPixelPoint } from "./official-map-warp.ts";

/** Max distance (m) from a piste/lift centre line to place the skier on its drawn line. */
export const SNAP_RADIUS_M = 45;
/** Once on a line, the skier stays on it up to this distance (m). */
export const SNAP_HOLD_RADIUS_M = 60;
const PREVIOUS_BONUS_M = 15;
const REPORTED_BONUS_M = 10;
const ROUTE_TOLERANCE_M = 6;

type Trace = readonly OfficialTracePoint[];
type TraceTable = Readonly<Record<string, Trace>>;

type Prepared = {
  seg: Segment;
  pts: { x: number; y: number; along: number }[];
  length: number;
  reversed: boolean;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

function isReversed(seg: Segment): boolean {
  if (seg.dir === "reverse") return true;
  if (seg.dir === "forward" || seg.coords.length < 2) return false;
  const first = seg.coords[0][2];
  const last = seg.coords[seg.coords.length - 1][2];
  return seg.kind === "lift" ? first > last : first < last;
}

function prepare(seg: Segment): Prepared {
  const pts: Prepared["pts"] = [];
  let along = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [lon, lat] of seg.coords) {
    const p = project(lon, lat);
    const prev = pts[pts.length - 1];
    if (prev) along += Math.hypot(p.x - prev.x, p.y - prev.y);
    pts.push({ x: p.x, y: p.y, along });
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { seg, pts, length: along, reversed: isReversed(seg), minX, maxX, minY, maxY };
}

const PREPARED: Prepared[] = resort.segments
  .filter((s) => s.kind !== "link" && s.coords.length >= 2)
  .map(prepare);
const PREPARED_BY_ID = new Map(PREPARED.map((p) => [p.seg.id, p]));

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function projectOnPrepared(prep: Prepared, x: number, y: number) {
  let dist = Infinity;
  let along = 0;
  for (let i = 1; i < prep.pts.length; i++) {
    const a = prep.pts[i - 1];
    const b = prep.pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? clamp01(((x - a.x) * dx + (y - a.y) * dy) / l2) : 0;
    const d = Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
    if (d < dist) {
      dist = d;
      along = a.along + t * (b.along - a.along);
    }
  }
  const raw = prep.length > 0 ? along / prep.length : 0;
  return { distanceM: dist, fraction: clamp01(prep.reversed ? 1 - raw : raw) };
}

/**
 * Progress of a GPS position along a segment: 0 at the top of a piste or the
 * bottom of a lift, 1 at the other end.
 */
export function segmentProgress(
  seg: Segment,
  lon: number,
  lat: number,
): { fraction: number; distanceM: number } {
  const prep = PREPARED_BY_ID.get(seg.id) ?? prepare(seg);
  const p = project(lon, lat);
  return projectOnPrepared(prep, p.x, p.y);
}

function traceLengths(trace: Trace): number[] {
  const out = [0];
  for (let i = 1; i < trace.length; i++) {
    out.push(out[i - 1] + Math.hypot(trace[i][0] - trace[i - 1][0], trace[i][1] - trace[i - 1][1]));
  }
  return out;
}

/** Point at the given fraction of a drawn line's length. */
export function pointOnTrace(trace: Trace, fraction: number): { x: number; y: number } {
  if (trace.length === 0) return { x: 0, y: 0 };
  const lengths = traceLengths(trace);
  const target = clamp01(fraction) * lengths[lengths.length - 1];
  for (let i = 1; i < trace.length; i++) {
    if (lengths[i] >= target) {
      const span = lengths[i] - lengths[i - 1];
      const t = span > 0 ? (target - lengths[i - 1]) / span : 0;
      const a = trace[i - 1];
      const b = trace[i];
      return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
    }
  }
  const last = trace[trace.length - 1];
  return { x: last[0], y: last[1] };
}

/** Converts progress on a GPS segment into the matching position on its drawn line. */
export function traceFraction(segId: string, fraction: number): number {
  const junctions = OFFICIAL_MAP_JUNCTIONS[segId];
  if (!junctions) return fraction;
  let g0 = 0;
  let t0 = 0;
  for (const [g1, t1] of [...junctions, [1, 1] as const]) {
    if (fraction <= g1) {
      const span = g1 - g0;
      return t0 + (span > 0 ? (fraction - g0) / span : 0) * (t1 - t0);
    }
    g0 = g1;
    t0 = t1;
  }
  return 1;
}

function sliceTrace(trace: Trace, from: number, to: number): { x: number; y: number }[] {
  const lengths = traceLengths(trace);
  const total = lengths[lengths.length - 1] || 1;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const out = [pointOnTrace(trace, lo)];
  for (let i = 1; i < trace.length - 1; i++) {
    const f = lengths[i] / total;
    if (f > lo && f < hi) out.push({ x: trace[i][0], y: trace[i][1] });
  }
  out.push(pointOnTrace(trace, hi));
  return to < from ? out.reverse() : out;
}

export function officialTrace(segId: string): Trace | null {
  const t = OFFICIAL_MAP_TRACES[segId];
  return t && t.length >= 2 ? t : null;
}

export type SnapHint = {
  speed?: number | null;
  /** Segment the app currently reports for this skier. */
  currentSegId?: string | null;
  /** Name/kind of the segment reported by a friend's phone. */
  currentSegName?: string | null;
  currentSegKind?: string | null;
  /** Segment this skier was placed on previously. */
  prevSegId?: string | null;
};

export type OfficialSnap = OfficialPixelPoint & {
  segId: string | null;
  fraction: number | null;
};

/** Places a skier on the drawn piste/lift of the official plan, or falls back to the warped position. */
export function snapToOfficialMap(
  lon: number,
  lat: number,
  hint: SnapHint = {},
  traces: TraceTable = OFFICIAL_MAP_TRACES,
): OfficialSnap {
  const fallback = (): OfficialSnap => ({
    ...gpsToOfficialPixel(lon, lat),
    segId: null,
    fraction: null,
  });
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return fallback();

  const location = locateSkierOnDomain({ lon, lat, speed: hint.speed });
  if (!location || location.kind === "poi") return fallback();
  const reported = new Set(location.target?.segIds ?? []);

  const p = project(lon, lat);
  let best: { prep: Prepared; fraction: number; score: number } | null = null;
  for (const prep of PREPARED) {
    const id = prep.seg.id;
    const isPrev = hint.prevSegId === id;
    const radius = isPrev ? SNAP_HOLD_RADIUS_M : SNAP_RADIUS_M;
    if (p.x < prep.minX - radius || p.x > prep.maxX + radius) continue;
    if (p.y < prep.minY - radius || p.y > prep.maxY + radius) continue;
    const hit = projectOnPrepared(prep, p.x, p.y);
    if (hit.distanceM > radius) continue;
    let score = hit.distanceM;
    if (isPrev) score -= PREVIOUS_BONUS_M;
    if (reported.has(id)) score -= REPORTED_BONUS_M;
    if (hint.currentSegId === id) score -= REPORTED_BONUS_M;
    else if (
      hint.currentSegName &&
      prep.seg.name === hint.currentSegName &&
      (!hint.currentSegKind || prep.seg.kind === hint.currentSegKind)
    ) {
      score -= REPORTED_BONUS_M;
    }
    if (!best || score < best.score) best = { prep, fraction: hit.fraction, score };
  }
  if (!best) return fallback();
  const trace = traces[best.prep.seg.id];
  if (!trace || trace.length < 2) return fallback();
  const pt = pointOnTrace(trace, traceFraction(best.prep.seg.id, best.fraction));
  return { x: pt.x, y: pt.y, inBounds: true, segId: best.prep.seg.id, fraction: best.fraction };
}

/** Same as snapToOfficialMap in piste-map world coordinates (y = -pixelY). */
export function snapToOfficialWorld(lon: number, lat: number, hint?: SnapHint): OfficialSnap {
  const s = snapToOfficialMap(lon, lat, hint);
  return { ...s, y: -s.y };
}

/** Position of a point known to belong to one of the given segments. */
export function segmentPointOnOfficialMap(
  segIds: readonly string[],
  lon: number,
  lat: number,
): OfficialPixelPoint {
  const p = project(lon, lat);
  let best: { id: string; fraction: number; dist: number } | null = null;
  for (const id of segIds) {
    const prep = PREPARED_BY_ID.get(id);
    if (!prep) continue;
    const hit = projectOnPrepared(prep, p.x, p.y);
    if (!best || hit.distanceM < best.dist)
      best = { id, fraction: hit.fraction, dist: hit.distanceM };
  }
  const trace = best ? officialTrace(best.id) : null;
  if (!best || !trace) return gpsToOfficialPixel(lon, lat);
  return { ...pointOnTrace(trace, traceFraction(best.id, best.fraction)), inBounds: true };
}

/**
 * Redraws a route (GPS line) along the drawn pistes and lifts of the official plan.
 * Parts without a drawn line keep the warped position.
 */
export function routeOnOfficialMap(
  line: readonly (readonly [number, number])[],
  stepSegIds: readonly string[] = [],
): { x: number; y: number }[] {
  if (line.length < 2) return [];
  const preferred = new Set<string>();
  for (const id of stepSegIds) for (const r of relatedSegmentIds(id)) preferred.add(r);
  const pts = line.map(([lon, lat]) => project(lon, lat));
  const out: { x: number; y: number }[] = [];
  const state: { run: { prep: Prepared; from: number; to: number } | null } = { run: null };
  let gap: { x: number; y: number }[] = [];
  let gapM = 0;

  const push = (q: { x: number; y: number }) => {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - q.x, last.y - q.y) > 0.5) out.push({ x: q.x, y: q.y });
  };
  const flushRun = () => {
    const run = state.run;
    if (!run) return;
    const trace = officialTrace(run.prep.seg.id);
    if (trace) {
      const id = run.prep.seg.id;
      for (const q of sliceTrace(trace, traceFraction(id, run.from), traceFraction(id, run.to)))
        push(q);
    }
    state.run = null;
  };
  const flushGap = (closing: boolean) => {
    // Short liaisons between two drawn lines are bridged directly.
    if (!(closing && out.length > 0 && gapM < 120)) for (const q of gap) push(q);
    gap = [];
    gapM = 0;
  };

  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    let best: { prep: Prepared; from: number; to: number; score: number } | null = null;
    for (const prep of PREPARED) {
      const r = ROUTE_TOLERANCE_M;
      if (mx < prep.minX - r || mx > prep.maxX + r || my < prep.minY - r || my > prep.maxY + r)
        continue;
      const mid = projectOnPrepared(prep, mx, my);
      if (mid.distanceM > r) continue;
      const ha = projectOnPrepared(prep, a.x, a.y);
      const hb = projectOnPrepared(prep, b.x, b.y);
      if (ha.distanceM > r || hb.distanceM > r) continue;
      let score = mid.distanceM + ha.distanceM + hb.distanceM;
      if (state.run?.prep === prep) score -= 4;
      if (preferred.has(prep.seg.id)) score -= 3;
      if (!best || score < best.score) best = { prep, from: ha.fraction, to: hb.fraction, score };
    }
    if (best && officialTrace(best.prep.seg.id)) {
      if (gap.length > 0) flushGap(true);
      if (state.run && state.run.prep === best.prep) state.run.to = best.to;
      else {
        flushRun();
        state.run = { prep: best.prep, from: best.from, to: best.to };
      }
      continue;
    }
    flushRun();
    if (gap.length === 0 && out.length === 0)
      gap.push(gpsToOfficialPixel(line[i - 1][0], line[i - 1][1]));
    gap.push(gpsToOfficialPixel(line[i][0], line[i][1]));
    gapM += Math.hypot(b.x - a.x, b.y - a.y);
  }
  flushRun();
  flushGap(false);
  return out;
}
