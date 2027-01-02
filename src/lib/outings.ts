import { isTravelReversed } from "./direction-arrows.ts";
import { isValidOutingSample } from "./friend-status.ts";
import { haversine, project, unproject } from "./geo.ts";
import { liftSpecFor } from "./lift-specs.ts";
import {
  matchHere,
  relatedSegmentIds,
  routePieces,
  segmentById,
  type Difficulty,
  type Match,
  type Segment,
} from "./network.ts";

/**
 * Daily ski outings ("Sortie"): one record per calendar day in Europe/Paris,
 * kept on the device. Pure functions only, so they can be unit-tested.
 */

export const OUTINGS_STORAGE_KEY = "isola-piste:outings-v1";
export const LEGACY_OUTING_STORAGE_KEY = "isola-piste-outing-v1";
export const OUTING_TIME_ZONE = "Europe/Paris";

export type OutingStatus = "running" | "paused" | "finished";

export type OutingVisit = {
  segId: string;
  kind: "piste" | "lift";
  name: string;
  difficulty: Difficulty | null;
  aerialway: string | null;
  startedAt: number;
  endedAt: number;
  distanceM: number;
};

/** [x, y] in projected metres; a third value of 1 starts a new stroke. */
export type TracePoint = [number, number] | [number, number, 1];

type Anchor = { lon: number; lat: number; ts: number; segId?: string | null };

export type OutingDay = {
  day: string;
  status: OutingStatus;
  startedAt: number;
  endedAt: number | null;
  /** Running time already folded in (pauses excluded). */
  activeMs: number;
  /** Start of the current running span, when status is "running". */
  runningSince: number | null;
  lastSeenAt: number;
  distanceM: number;
  downM: number;
  upM: number;
  maxMps: number;
  movingMs: number;
  liftMs: number;
  visits: OutingVisit[];
  candidate: OutingVisit | null;
  /** A different feature seen briefly while a candidate is building up. */
  challenger?: OutingVisit | null;
  /** Lift candidate: lowest/highest elevation seen on real fixes (m). */
  liftEle?: { lo: number; hi: number } | null;
  trace: TracePoint[];
  anchor: Anchor | null;
  eleRef: { ele: number; src: string } | null;
};

export type OutingJournal = {
  version: 1;
  days: Record<string, OutingDay>;
  /** Day the skier deleted while it was today: don't auto-start it again. */
  suppressedDay: string | null;
  /** Last native GPS fix already counted (Android 1.4+). */
  fixLog?: { id: string; seq: number };
  /** Legacy outing fragments have been regrouped. */
  legacyRepaired?: boolean;
};

export type OutingFix = {
  now: number;
  lon: number;
  lat: number;
  speedMps: number;
  accuracy?: number | null;
  ele?: number | null;
  match: Match | null;
  /** Rebuilt point inside a GPS gap: never sets the top speed. */
  synthetic?: boolean;
  /** Speed reported by the phone itself (m/s), before any estimate. Never stored. */
  reportedSpeedMps?: number | null;
  /** Cleaned fix (smoothed, stop-aware). Never stored. */
  clean?: CleanFix;
};

export type CleanFix = {
  /** Smoothed position, projected metres. */
  x: number;
  y: number;
  /** Smoothed position a few seconds earlier. */
  refX: number;
  refY: number;
  refT: number;
  stopped: boolean;
  /** Speed from smoothed positions (m/s), null if unknown. */
  v: number | null;
  /** Robust speed candidate for the top speed (m/s), null if unknown. */
  topV: number | null;
  /** Speed reported by the phone (m/s). */
  gpsV: number;
  /** Speed reported by the phone itself, before any estimate (m/s). */
  phoneV?: number | null;
};

export type AutoStartProbe = { day: string; movedM: number; last: Anchor | null };

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: OUTING_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "YYYY-MM-DD" of a timestamp in Europe/Paris. */
export function dayKeyOf(ts: number): string {
  const parts = dayFormatter.formatToParts(new Date(ts));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return get("year") + "-" + get("month") + "-" + get("day");
}

export function emptyJournal(): OutingJournal {
  return { version: 1, days: {}, suppressedDay: null };
}

export function newDay(now: number): OutingDay {
  return {
    day: dayKeyOf(now),
    status: "running",
    startedAt: now,
    endedAt: null,
    activeMs: 0,
    runningSince: now,
    lastSeenAt: now,
    distanceM: 0,
    downM: 0,
    upM: 0,
    maxMps: 0,
    movingMs: 0,
    liftMs: 0,
    visits: [],
    candidate: null,
    trace: [],
    anchor: null,
    eleRef: null,
  };
}

export function totalMsOf(d: OutingDay, now: number): number {
  const live =
    d.status === "running" && d.runningSince != null ? Math.max(0, now - d.runningSince) : 0;
  return d.activeMs + live;
}

function withDay(j: OutingJournal, d: OutingDay): OutingJournal {
  return { ...j, days: { ...j.days, [d.day]: d } };
}

function stopClock(d: OutingDay, at: number, status: OutingStatus): OutingDay {
  return {
    ...d,
    status,
    activeMs: totalMsOf(d, at),
    runningSince: null,
    endedAt: status === "finished" ? at : null,
    candidate: null,
    challenger: null,
    anchor: null,
    eleRef: null,
  };
}

/** Closes any outing left open on a previous day. */
export function rollover(j: OutingJournal, now: number): OutingJournal {
  const today = dayKeyOf(now);
  let next = j;
  for (const d of Object.values(j.days)) {
    if (d.day < today && d.status !== "finished") {
      const end = Math.max(d.lastSeenAt, d.runningSince ?? d.lastSeenAt);
      next = withDay(next, stopClock(d, end, "finished"));
    }
  }
  if (next.suppressedDay && next.suppressedDay < today) next = { ...next, suppressedDay: null };
  return next;
}

export function todayOf(j: OutingJournal, now: number): OutingDay | null {
  return j.days[dayKeyOf(now)] ?? null;
}

/** Starts today's outing, or resumes it if it was paused or finished. */
export function startOrResume(j: OutingJournal, now: number): OutingJournal {
  const base = { ...rollover(j, now), suppressedDay: null };
  const d = todayOf(base, now);
  if (!d) return withDay(base, newDay(now));
  if (d.status === "running") return base;
  return withDay(base, {
    ...d,
    status: "running",
    runningSince: now,
    endedAt: null,
    lastSeenAt: now,
    anchor: null,
    eleRef: null,
  });
}

export function pauseOuting(j: OutingJournal, now: number): OutingJournal {
  const base = rollover(j, now);
  const d = todayOf(base, now);
  if (!d || d.status !== "running") return base;
  return withDay(base, { ...stopClock(d, now, "paused"), lastSeenAt: Math.max(d.lastSeenAt, now) });
}

export function finishOuting(j: OutingJournal, now: number): OutingJournal {
  const base = rollover(j, now);
  const d = todayOf(base, now);
  if (!d || d.status === "finished") return base;
  return withDay(base, { ...stopClock(d, now, "finished"), lastSeenAt: now });
}

export function deleteDay(j: OutingJournal, day: string, now: number): OutingJournal {
  const days = { ...j.days };
  delete days[day];
  return {
    ...j,
    days,
    suppressedDay: day === dayKeyOf(now) ? day : j.suppressedDay,
  };
}

export function listDays(j: OutingJournal): OutingDay[] {
  return Object.values(j.days).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}

// ---------- elevation ----------

const segCache = new Map<string, { x: number; y: number; ele: number }[]>();

function segPoints(seg: Segment) {
  let pts = segCache.get(seg.id);
  if (!pts) {
    pts = seg.coords.map(([lon, lat, ele]) => ({ ...project(lon, lat), ele }));
    segCache.set(seg.id, pts);
  }
  return pts;
}

/** Elevation of the domain at the closest point of a segment. */
export function segmentElevationAt(segId: string, lon: number, lat: number): number | null {
  const seg = segmentById(segId);
  if (!seg || seg.coords.length === 0) return null;
  const pts = segPoints(seg);
  const p = project(lon, lat);
  if (pts.length === 1) return Number.isFinite(pts[0].ele) ? pts[0].ele : null;
  let best = Infinity;
  let ele: number | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
    const dist = Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
    if (dist < best) {
      best = dist;
      ele = a.ele + (b.ele - a.ele) * t;
    }
  }
  return ele != null && Number.isFinite(ele) && ele > 0 ? ele : null;
}

const ELE_STEP_M = 4;

// ---------- visits ----------

function isNamedFeature(m: Match | null): m is Match & { kind: "piste" | "lift" } {
  return Boolean(m && (m.kind === "piste" || m.kind === "lift") && m.name && m.name !== "Liaison");
}

function sameFeature(a: { kind: string; name: string }, b: { kind: string; name: string }) {
  return a.kind === b.kind && a.name === b.name;
}

export function isConfirmedVisit(v: OutingVisit): boolean {
  const seg = segmentById(v.segId);
  const min = seg ? Math.min(120, Math.max(40, seg.lengthM * 0.3)) : 80;
  if (v.distanceM < min) return false;
  // A piste brushed for a few seconds is not a visit.
  if (v.kind === "piste" && v.endedAt - v.startedAt < 8_000 && v.distanceM < 150) return false;
  return true;
}

const MERGE_GAP_MS = 90_000;
/** Same piste seen again within this delay, with no other piste or lift between: same visit. */
const SAME_PISTE_MERGE_MS = 6 * 60_000;

type VisitEvidence = {
  /** Point rebuilt across a GPS gap. */
  synthetic?: boolean;
  /** Elevation of the fix on its segment (m). */
  ele?: number | null;
};

/** Upward progress (m) real fixes must show along a lift before it is counted. */
const LIFT_RISE_M = 40;

function trackVisit(
  d: OutingDay,
  m: Match | null,
  now: number,
  moved: number,
  ev: VisitEvidence = {},
): OutingDay {
  if (!isNamedFeature(m)) return d;
  // Points rebuilt across a GPS gap can never create or confirm a lift.
  if (m.kind === "lift" && ev.synthetic) {
    const last = d.visits[d.visits.length - 1];
    if (
      last &&
      last.kind === "lift" &&
      sameFeature(last, m) &&
      now - last.endedAt <= MERGE_GAP_MS
    ) {
      const visits = d.visits.slice();
      visits[visits.length - 1] = { ...last, endedAt: now };
      return { ...d, visits };
    }
    return d;
  }
  const last = d.visits[d.visits.length - 1];
  const mergeMs = last && last.kind === "piste" ? SAME_PISTE_MERGE_MS : MERGE_GAP_MS;
  if (last && sameFeature(last, m) && now - last.endedAt <= mergeMs) {
    const visits = d.visits.slice();
    visits[visits.length - 1] = { ...last, endedAt: now, distanceM: last.distanceM + moved };
    return { ...d, visits, candidate: null, challenger: null };
  }
  const fresh = (): OutingVisit => ({
    segId: m.segId,
    kind: m.kind,
    name: m.name,
    difficulty: m.difficulty,
    aerialway: m.aerialway,
    startedAt: now,
    endedAt: now,
    distanceM: 0,
  });
  const grow = (v: OutingVisit): OutingVisit => ({
    ...v,
    endedAt: now,
    distanceM: v.distanceM + moved,
  });
  let c = d.candidate;
  let ch = d.challenger ?? null;
  if (!c || now - c.endedAt > MERGE_GAP_MS) {
    c = fresh();
    ch = null;
  } else if (sameFeature(c, m)) {
    c = grow(c);
  } else {
    // A brief flicker onto a neighbouring feature must not reset progress.
    ch = ch && sameFeature(ch, m) && now - ch.endedAt <= MERGE_GAP_MS ? grow(ch) : fresh();
    if (ch.distanceM > c.distanceM || now - c.endedAt > 20_000) {
      c = ch;
      ch = null;
    }
  }
  let liftEle = d.liftEle ?? null;
  const sameCandidate = Boolean(
    d.candidate && d.candidate.startedAt === c.startedAt && d.candidate.segId === c.segId,
  );
  if (c.kind === "lift") {
    const ele = ev.ele;
    if (ele != null && Number.isFinite(ele)) {
      liftEle =
        liftEle && sameCandidate
          ? { lo: Math.min(liftEle.lo, ele), hi: Math.max(liftEle.hi, ele) }
          : { lo: ele, hi: ele };
    } else if (!sameCandidate) liftEle = null;
  }
  // A lift is only counted once real fixes have risen along it.
  const roseEnough =
    c.kind !== "lift" || (liftEle != null && liftEle.hi - liftEle.lo >= LIFT_RISE_M);
  if (isConfirmedVisit(c) && roseEnough)
    return { ...d, visits: [...d.visits, c], candidate: null, challenger: null, liftEle: null };
  return { ...d, candidate: c, challenger: ch, liftEle: c.kind === "lift" ? liftEle : null };
}

// ---------- trace ----------

const TRACE_STEP_M = 30;
const TRACE_MAX = 360;

function pushTrace(trace: TracePoint[], lon: number, lat: number, fresh: boolean): TracePoint[] {
  const p = project(lon, lat);
  const x = Math.round(p.x);
  const y = Math.round(p.y);
  const last = trace[trace.length - 1];
  if (last && !fresh && Math.hypot(last[0] - x, last[1] - y) < TRACE_STEP_M) return trace;
  const pt: TracePoint = last && fresh ? [x, y, 1] : [x, y];
  const next = [...trace, pt];
  if (next.length <= TRACE_MAX) return next;
  return next.filter((q, i) => i % 2 === 0 || q[2] === 1 || i === next.length - 1);
}

// ---------- recording ----------

const MAX_GAP_MS = 60_000;
const MOVING_MPS = 1.2;
/** Longest GPS gap that is still rebuilt along the ski domain. */
export const MAX_BRIDGE_MS = 15 * 60_000;
const BRIDGE_STEP_M = 25;

type PathPt = { x: number; y: number; segId: string };

function matchOf(segId: string): Match | null {
  const seg = segmentById(segId);
  if (!seg) return null;
  return {
    segId: seg.id,
    name: seg.name,
    kind: seg.kind,
    difficulty: seg.difficulty,
    aerialway: seg.aerialway,
    distanceM: 0,
    near: false,
  };
}

const featureCache = new Map<string, PathPt[]>();

/** All segments of a piste or lift, chained in travel order. */
function featurePath(segId: string): PathPt[] {
  const seg = segmentById(segId);
  if (!seg) return [];
  const key = seg.kind + "|" + seg.name + "|" + (seg.kind === "link" || !seg.name ? seg.id : "");
  const cached = featureCache.get(key);
  if (cached) return cached;
  const parts = relatedSegmentIds(segId)
    .map(segmentById)
    .filter((s): s is Segment => Boolean(s && s.coords.length > 1))
    .map((s) => {
      const pts = segPoints(s).map((p) => ({ x: p.x, y: p.y, ele: p.ele, segId: s.id }));
      return isTravelReversed(s) ? pts.reverse() : pts;
    });
  const up = seg.kind === "lift";
  parts.sort((a, b) => (up ? a[0].ele - b[0].ele : b[0].ele - a[0].ele));
  const out: PathPt[] = [];
  while (parts.length) {
    let pick = 0;
    const tail = out[out.length - 1];
    if (tail) {
      let best = Infinity;
      parts.forEach((p, i) => {
        const dd = Math.hypot(p[0].x - tail.x, p[0].y - tail.y);
        if (dd < best) {
          best = dd;
          pick = i;
        }
      });
    }
    for (const p of parts.splice(pick, 1)[0]) out.push({ x: p.x, y: p.y, segId: p.segId });
  }
  featureCache.set(key, out);
  return out;
}

function locate(path: PathPt[], lon: number, lat: number) {
  const p = project(lon, lat);
  let along = 0;
  let best = { dist: Infinity, along: 0 };
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const t =
      len > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len))) : 0;
    const dist = Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
    if (dist < best.dist) best = { dist, along: along + len * t };
    along += len;
  }
  return best;
}

function pointAt(path: PathPt[], cum: number[], at: number): PathPt {
  let i = 1;
  while (i < path.length - 1 && cum[i] < at) i++;
  const a = path[i - 1];
  const b = path[i];
  const len = cum[i] - cum[i - 1];
  const t = len > 0 ? Math.max(0, Math.min(1, (at - cum[i - 1]) / len)) : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, segId: b.segId };
}

function cumulative(path: PathPt[]) {
  const cum = [0];
  for (let i = 1; i < path.length; i++)
    cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  return cum;
}

/** Path the skier most likely followed between two fixes separated by a gap. */
function gapPath(
  prev: Anchor,
  fix: OutingFix,
): { path: PathPt[]; from: number; to: number } | null {
  const dtS = (fix.now - prev.ts) / 1000;
  const before = prev.segId ? matchOf(prev.segId) : matchHere(prev.lon, prev.lat);
  const after = fix.match;
  if (!before || !after || before.kind === "link" || after.kind === "link") return null;
  const plausible = (len: number) => len >= 40 && len / dtS >= MOVING_MPS && len / dtS <= 25;

  if (sameFeature(before, after)) {
    const path = featurePath(before.segId);
    if (path.length > 1) {
      const a = locate(path, prev.lon, prev.lat);
      const b = locate(path, fix.lon, fix.lat);
      const len = b.along - a.along;
      if (a.dist < 80 && b.dist < 80 && plausible(len)) return { path, from: a.along, to: b.along };
    }
  }

  const route = routePieces(prev.lon, prev.lat, fix.lon, fix.lat, 80);
  if (!route || route.pieces.length === 0) return null;
  const path: PathPt[] = [];
  for (const piece of route.pieces) {
    for (const [lon, lat] of piece.coords) path.push({ ...project(lon, lat), segId: piece.segId });
  }
  if (path.length < 2) return null;
  const cum = cumulative(path);
  const len = cum[cum.length - 1];
  const straight = haversine(prev.lon, prev.lat, fix.lon, fix.lat);
  if (!plausible(len)) return null;
  // A long detour, or a route needing far more time than the gap, is a guess too far.
  if (len > Math.max(straight * 2.2, straight + 400)) return null;
  if (route.seconds > dtS * 2 + 60) return null;
  return { path, from: 0, to: len };
}

function bridgeGap(d: OutingDay, prev: Anchor, fix: OutingFix): OutingDay | null {
  const dtMs = fix.now - prev.ts;
  if (dtMs > MAX_BRIDGE_MS) return null;
  const g = gapPath(prev, fix);
  if (!g) return null;
  const cum = cumulative(g.path);
  const len = g.to - g.from;
  const n = Math.max(
    2,
    Math.ceil(dtMs / 20_000),
    Math.min(Math.ceil(len / BRIDGE_STEP_M), Math.floor(dtMs / 1500)),
  );
  const speed = len / (dtMs / 1000);
  let cur = d;
  // Start the rebuilt stretch from the previous position on its own feature.
  const startPt = pointAt(g.path, cum, g.from);
  const startMatch = matchOf(startPt.segId);
  if (startMatch && !cur.eleRef) {
    const ll = unproject(startPt.x, startPt.y);
    const ele = segmentElevationAt(startMatch.segId, ll.lon, ll.lat);
    if (ele != null)
      cur = {
        ...cur,
        eleRef: { ele, src: "map" + (startMatch.kind === "lift" ? "-lift" : "-ski") },
      };
  }
  if (startMatch) cur = trackVisit(cur, startMatch, prev.ts, 0, { synthetic: true });
  for (let i = 1; i < n; i++) {
    const pt = pointAt(g.path, cum, g.from + (len * i) / n);
    const ll = unproject(pt.x, pt.y);
    cur = recordOnDay(cur, {
      now: Math.round(prev.ts + (dtMs * i) / n),
      lon: ll.lon,
      lat: ll.lat,
      speedMps: speed,
      accuracy: fix.accuracy,
      ele: null,
      match: matchOf(pt.segId),
      synthetic: true,
    });
  }
  return recordOnDay(cur, { ...fix, synthetic: true, speedMps: speed });
}

function matchFromSegId(segId: string | null | undefined): Match | null {
  if (!segId) return null;
  const seg = segmentById(segId);
  if (!seg) return null;
  return {
    segId: seg.id,
    name: seg.name,
    kind: seg.kind,
    difficulty: seg.difficulty,
    aerialway: seg.aerialway,
    distanceM: 0,
    near: false,
  };
}

/**
 * A top-speed candidate must be backed by the phone's own speed reading:
 * a GPS position jump can raise the position speed, not the Doppler speed.
 */
function supportedTop(topV: number, gpsSpeed: number): number {
  if (!Number.isFinite(gpsSpeed) || gpsSpeed <= 0) return topV;
  return Math.min(topV, Math.max(gpsSpeed, topV - 1.5));
}

/** Above this speed (m/s, ~40 km/h), the phone's own reading must back the estimate. */
const HIGH_TOP_MPS = 11;

/**
 * A very high top speed is kept only if the phone's own speed reading around
 * that moment supports it: a GPS position jump can look fast while the phone
 * itself reports standing still.
 */
function unsupportedHighTop(topV: number, phoneV: number | null | undefined): boolean {
  if (phoneV === undefined || topV <= HIGH_TOP_MPS) return false;
  const phone = phoneV != null && Number.isFinite(phoneV) ? Math.max(0, phoneV) : 0;
  return phone < topV * 0.6;
}

function recordClean(d: OutingDay, fix: OutingFix, c: CleanFix): OutingDay {
  const here: Anchor = { lon: fix.lon, lat: fix.lat, ts: fix.now, segId: fix.match?.segId ?? null };
  const prev = d.anchor;
  if (prev && fix.now > prev.ts) {
    const gap = fix.now - prev.ts;
    if (
      gap > MAX_GAP_MS ||
      (gap >= 15_000 && haversine(prev.lon, prev.lat, fix.lon, fix.lat) > 120)
    ) {
      const bridged = bridgeGap(d, prev, fix);
      if (bridged) {
        const top =
          fix.match?.kind === "piste" && c.topV != null
            ? Math.max(bridged.maxMps, supportedTop(c.topV, c.gpsV))
            : bridged.maxMps;
        return { ...bridged, maxMps: top };
      }
    }
  }
  if (!prev || fix.now - prev.ts > MAX_GAP_MS || fix.now < prev.ts) {
    return {
      ...d,
      anchor: here,
      eleRef: null,
      lastSeenAt: fix.now,
      trace: pushTrace(d.trace, fix.lon, fix.lat, true),
    };
  }
  const dtMs = fix.now - prev.ts;
  if (dtMs < 700) return d;
  const pPrev = project(prev.lon, prev.lat);
  const hop = Math.hypot(c.x - pPrev.x, c.y - pPrev.y);
  if (hop / (dtMs / 1000) > 36.1) return { ...d, anchor: here, eleRef: null };

  const kind = fix.match?.kind;
  const isLift = kind === "lift";
  const isPiste = kind === "piste";
  const step = cleanStep(matchFromSegId(prev.segId), fix.match, {
    ...c,
    refX: pPrev.x,
    refY: pPrev.y,
  });
  // Movement is judged over a few seconds, so GPS noise does not look like skiing.
  const baseS = Math.max(0.7, (fix.now - c.refT) / 1000);
  const baseD = Math.hypot(c.x - c.refX, c.y - c.refY);
  const noise = Math.max(3, Math.min(12, (fix.accuracy ?? 10) * 0.45));
  const moving = !c.stopped && baseD >= noise && baseD / baseS >= 0.7;
  const moved = moving && step.moved > 0.3 ? step.moved : 0;

  let next: OutingDay = {
    ...d,
    anchor: here,
    lastSeenAt: fix.now,
    distanceM: d.distanceM + (isLift ? 0 : moved),
    movingMs: d.movingMs + (!isLift && moving ? dtMs : 0),
    liftMs: d.liftMs + (isLift && !c.stopped ? dtMs : 0),
    maxMps:
      isPiste && moving && c.topV != null && !unsupportedHighTop(c.topV, c.phoneV)
        ? Math.max(d.maxMps, Math.min(supportedTop(c.topV, c.gpsV), 36.1))
        : d.maxMps,
    trace: moved > 0 ? pushTrace(d.trace, fix.lon, fix.lat, false) : d.trace,
  };

  const domainEle = fix.match ? segmentElevationAt(fix.match.segId, fix.lon, fix.lat) : null;
  const gpsEle = fix.ele != null && Number.isFinite(fix.ele) ? fix.ele : null;
  const ele = domainEle ?? gpsEle;
  const src = (domainEle != null ? "map" : "gps") + (isLift ? "-lift" : "-ski");
  if (ele != null) {
    const ref = d.eleRef;
    if (!ref || ref.src !== src) {
      next.eleRef = { ele, src };
    } else {
      const delta = ele - ref.ele;
      if (Math.abs(delta) >= ELE_STEP_M) {
        if (isLift && delta > 0) next.upM += delta;
        if (!isLift && delta < 0) next.downM += -delta;
        next.eleRef = { ele, src };
      }
    }
  }
  next = trackVisit(next, fix.match, fix.now, moved, {
    synthetic: Boolean(fix.synthetic),
    ele: domainEle ?? gpsEle,
  });
  return next;
}

/** Along-track progress (m) of a projected point on a segment, and its distance to it. */
function progressOnSegment(
  segId: string,
  x: number,
  y: number,
): { along: number; dist: number } | null {
  const seg = segmentById(segId);
  if (!seg || seg.coords.length < 2) return null;
  const pts = segPoints(seg);
  let along = 0;
  let best = { along: 0, dist: Infinity };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const t =
      len > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (len * len))) : 0;
    const dist = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
    if (dist < best.dist) best = { dist, along: along + len * t };
    along += len;
  }
  return best;
}

const PISTE_SNAP_M = 30;

/**
 * Distance skied between two cleaned positions: progress along the piste when
 * both ends are on the same piste, otherwise the smoothed straight hop.
 */
function cleanStep(
  prevMatch: Match | null,
  match: Match | null,
  c: CleanFix,
): { moved: number; hop: number } {
  const hop = Math.hypot(c.x - c.refX, c.y - c.refY);
  if (
    prevMatch &&
    match &&
    prevMatch.kind === "piste" &&
    match.kind === "piste" &&
    prevMatch.name === match.name
  ) {
    const a = progressOnSegment(prevMatch.segId, c.refX, c.refY);
    const b = progressOnSegment(match.segId, c.x, c.y);
    if (a && b && a.dist <= PISTE_SNAP_M && b.dist <= PISTE_SNAP_M) {
      const delta = Math.abs(b.along - a.along);
      // A jump to another part of the piste is not trusted.
      if (delta <= hop * 1.6 + 15) return { moved: delta, hop };
    }
  }
  return { moved: hop, hop };
}

export function recordOnDay(d: OutingDay, fix: OutingFix): OutingDay {
  if (d.status !== "running") return d;
  if (fix.clean && !fix.synthetic) return recordClean(d, fix, fix.clean);
  const acc = fix.accuracy;
  if (acc != null && Number.isFinite(acc) && acc > 25) return d;
  const here: Anchor = { lon: fix.lon, lat: fix.lat, ts: fix.now, segId: fix.match?.segId ?? null };
  const prev = d.anchor;
  if (prev && !fix.synthetic && fix.now > prev.ts) {
    const gap = fix.now - prev.ts;
    if (
      gap > MAX_GAP_MS ||
      (gap >= 15_000 && haversine(prev.lon, prev.lat, fix.lon, fix.lat) > 120)
    ) {
      const bridged = bridgeGap(d, prev, fix);
      if (bridged) {
        const top =
          fix.match?.kind === "piste" ? Math.max(bridged.maxMps, fix.speedMps) : bridged.maxMps;
        return { ...bridged, maxMps: top };
      }
    }
  }
  if (!prev || fix.now - prev.ts > MAX_GAP_MS || fix.now < prev.ts) {
    return {
      ...d,
      anchor: here,
      eleRef: null,
      lastSeenAt: fix.now,
      trace: pushTrace(d.trace, fix.lon, fix.lat, true),
    };
  }
  const dtMs = fix.now - prev.ts;
  if (dtMs < 1000) return d;
  const distM = haversine(prev.lon, prev.lat, fix.lon, fix.lat);
  if (!isValidOutingSample({ dtMs, distM, speedMps: fix.speedMps, accuracy: acc })) {
    return { ...d, anchor: here, eleRef: null };
  }
  const kind = fix.match?.kind;
  const isLift = kind === "lift";
  const isPiste = kind === "piste";
  const implied = distM / (dtMs / 1000);
  const jitter = Math.max(4, (acc ?? 10) * 0.5);
  // No usable speed reading yet: let a little more movement build up.
  if (!fix.synthetic && fix.speedMps < MOVING_MPS && distM < jitter && dtMs < 6000) return d;
  const moving =
    Boolean(fix.synthetic) ||
    fix.speedMps >= MOVING_MPS ||
    (distM >= jitter && implied >= MOVING_MPS);
  const moved = moving && distM > 1.5 ? distM : 0;

  let next: OutingDay = {
    ...d,
    anchor: here,
    lastSeenAt: fix.now,
    distanceM: d.distanceM + (isLift ? 0 : moved),
    movingMs: d.movingMs + (!isLift && moving ? dtMs : 0),
    liftMs: d.liftMs + (isLift ? dtMs : 0),
    maxMps: isPiste && !fix.synthetic ? Math.max(d.maxMps, fix.speedMps) : d.maxMps,
    trace: moved > 0 ? pushTrace(d.trace, fix.lon, fix.lat, false) : d.trace,
  };

  // Vertical: domain elevation when on a piste or lift, GPS altitude otherwise.
  const domainEle = fix.match ? segmentElevationAt(fix.match.segId, fix.lon, fix.lat) : null;
  const gpsEle = fix.ele != null && Number.isFinite(fix.ele) ? fix.ele : null;
  const ele = domainEle ?? gpsEle;
  const src = (domainEle != null ? "map" : "gps") + (isLift ? "-lift" : "-ski");
  if (ele != null) {
    const ref = d.eleRef;
    if (!ref || ref.src !== src) {
      next.eleRef = { ele, src };
    } else {
      const delta = ele - ref.ele;
      if (Math.abs(delta) >= ELE_STEP_M) {
        if (isLift && delta > 0) next.upM += delta;
        if (!isLift && delta < 0) next.downM += -delta;
        next.eleRef = { ele, src };
      }
    }
  }

  next = trackVisit(next, fix.match, fix.now, moved, {
    synthetic: Boolean(fix.synthetic),
    ele: domainEle ?? gpsEle,
  });
  return next;
}

export const AUTO_START_M = 40;

/** Watches for the first real movement on the ski domain of a new day. */
export function probeAutoStart(
  probe: AutoStartProbe | null,
  fix: OutingFix,
): { probe: AutoStartProbe; start: boolean } {
  const day = dayKeyOf(fix.now);
  const base: AutoStartProbe = probe && probe.day === day ? probe : { day, movedM: 0, last: null };
  const acc = fix.accuracy;
  if (acc != null && Number.isFinite(acc) && acc > 25) return { probe: base, start: false };
  const here: Anchor = {
    lon: fix.lon,
    lat: fix.lat,
    ts: fix.now,
    segId: isNamedFeature(fix.match) ? fix.match.segId : null,
  };
  if (!isNamedFeature(fix.match)) {
    return { probe: { ...base, last: here }, start: false };
  }
  const prev = base.last;
  if (prev && prev.segId && fix.now - prev.ts > MAX_GAP_MS && fix.now - prev.ts <= MAX_BRIDGE_MS) {
    const gapM = haversine(prev.lon, prev.lat, fix.lon, fix.lat);
    const gapMps = gapM / ((fix.now - prev.ts) / 1000);
    if (gapM >= AUTO_START_M * 3 && gapMps >= MOVING_MPS && gapMps <= 25)
      return { probe: { day, movedM: base.movedM + gapM, last: here }, start: true };
  }
  if (!prev || fix.now - prev.ts > MAX_GAP_MS)
    return { probe: { ...base, last: here }, start: false };
  const dtMs = fix.now - prev.ts;
  if (dtMs < 1000) return { probe: base, start: false };
  const distM = haversine(prev.lon, prev.lat, fix.lon, fix.lat);
  const jitter = Math.max(6, (acc ?? 10) * 0.6);
  if (distM < jitter && dtMs < 8000) return { probe: base, start: false };
  const ok =
    distM >= jitter &&
    distM / (dtMs / 1000) >= MOVING_MPS &&
    isValidOutingSample({ dtMs, distM, speedMps: fix.speedMps, accuracy: acc });
  const movedM = base.movedM + (ok ? distM : 0);
  return { probe: { day, movedM, last: here }, start: movedM >= AUTO_START_M };
}

export function canAutoStart(j: OutingJournal, now: number): boolean {
  const day = dayKeyOf(now);
  return !j.days[day] && j.suppressedDay !== day;
}

/** Applies one GPS fix to the journal. */
export function recordFix(
  j: OutingJournal,
  fix: OutingFix,
  probe: AutoStartProbe | null,
): { journal: OutingJournal; probe: AutoStartProbe | null } {
  const base = rollover(j, fix.now);
  const d = todayOf(base, fix.now);
  if (!d) {
    if (!canAutoStart(base, fix.now)) return { journal: base, probe: null };
    const res = probeAutoStart(probe, fix);
    if (!res.start) return { journal: base, probe: res.probe };
    const from = probe?.last;
    let day = newDay(fix.now);
    if (from?.segId && fix.now - from.ts > MAX_GAP_MS && dayKeyOf(from.ts) === day.day) {
      day = { ...newDay(from.ts), anchor: from };
    }
    return { journal: withDay(base, recordOnDay(day, fix)), probe: null };
  }
  const next = recordOnDay(d, fix);
  return { journal: next === d ? base : withDay(base, next), probe: null };
}

// ---------- recap ----------

export type RecapFeature = {
  key: string;
  segId: string;
  name: string;
  difficulty: Difficulty | null;
  aerialway: string | null;
  count: number;
  distanceM: number;
};

export type OutingRecap = {
  day: string;
  distanceM: number;
  downM: number;
  upM: number;
  maxMps: number;
  movingMs: number;
  totalMs: number;
  descents: number;
  pistes: RecapFeature[];
  lifts: RecapFeature[];
  pisteRuns: number;
  liftRides: number;
};

function group(visits: OutingVisit[]): RecapFeature[] {
  const map = new Map<string, RecapFeature>();
  for (const v of visits) {
    const key = v.kind + "|" + v.name;
    const cur = map.get(key);
    if (cur) {
      cur.count += 1;
      cur.distanceM += v.distanceM;
    } else {
      map.set(key, {
        key,
        segId: v.segId,
        name: v.name,
        difficulty: v.difficulty,
        aerialway: v.aerialway ?? segmentById(v.segId)?.aerialway ?? null,
        count: 1,
        distanceM: v.distanceM,
      });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.distanceM - a.distanceM);
}

export function recapOf(d: OutingDay, now: number): OutingRecap {
  const pisteVisits = d.visits.filter((v) => v.kind === "piste");
  const liftVisits = d.visits.filter((v) => v.kind === "lift");
  let descents = 0;
  let prevKind: string | null = null;
  for (const v of d.visits) {
    if (v.kind === "piste" && prevKind !== "piste") descents += 1;
    prevKind = v.kind;
  }
  return {
    day: d.day,
    distanceM: d.distanceM,
    downM: d.downM,
    upM: d.upM,
    maxMps: d.maxMps,
    movingMs: d.movingMs,
    totalMs: totalMsOf(d, now),
    descents,
    pistes: group(pisteVisits),
    lifts: group(liftVisits),
    pisteRuns: pisteVisits.length,
    liftRides: liftVisits.length,
  };
}

// ---------- legacy migration ----------

type LegacyVisit = {
  segId?: string;
  kind?: string;
  name?: string;
  difficulty?: Difficulty | null;
  startedAt?: number;
  endedAt?: number;
  distanceM?: number;
};

type LegacyOuting = {
  active?: boolean;
  startedAt?: number | null;
  endedAt?: number | null;
  distanceM?: number;
  pisteMs?: number;
  liftMs?: number;
  maxMps?: number;
  visits?: LegacyVisit[];
  open?: LegacyVisit | null;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

function featureDrop(segId: string): { lengthM: number; dropM: number } {
  const ids = relatedSegmentIds(segId);
  const segs = ids.map(segmentById).filter((s): s is Segment => Boolean(s));
  if (segs.length === 0) return { lengthM: 0, dropM: 0 };
  const lengthM = segs.reduce((s, x) => s + x.lengthM, 0);
  const spec = segs[0].kind === "lift" ? liftSpecFor(ids) : null;
  const dropM =
    spec?.verticalM ?? Math.max(...segs.map((s) => s.top)) - Math.min(...segs.map((s) => s.base));
  return { lengthM, dropM: Math.max(0, dropM) };
}

/** Converts the single outing kept by older versions into a day record. */
export function migrateLegacyOuting(raw: unknown, now: number): OutingDay | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as LegacyOuting;
  const startedAt = num(o.startedAt);
  if (!startedAt) return null;
  const legacyVisits = [...(Array.isArray(o.visits) ? o.visits : []), ...(o.open ? [o.open] : [])];
  const fragments: OutingVisit[] = [];
  let downM = 0;
  let upM = 0;
  for (const v of legacyVisits) {
    if (!v || (v.kind !== "piste" && v.kind !== "lift") || !v.name || !v.segId) continue;
    const visit: OutingVisit = {
      segId: v.segId,
      kind: v.kind,
      name: v.name,
      difficulty: v.difficulty ?? null,
      aerialway: segmentById(v.segId)?.aerialway ?? null,
      startedAt: num(v.startedAt) || startedAt,
      endedAt: num(v.endedAt) || num(v.startedAt) || startedAt,
      distanceM: num(v.distanceM),
    };
    const { lengthM, dropM } = featureDrop(visit.segId);
    const share = lengthM > 0 ? Math.min(1, visit.distanceM / lengthM) : 0;
    if (visit.kind === "lift") upM += dropM * share;
    else downM += dropM * share;
    // Older versions split a run at every flicker: regroup the pieces before judging them.
    let target: OutingVisit | null = null;
    for (let i = fragments.length - 1; i >= 0; i--) {
      const f = fragments[i];
      if (sameFeature(f, visit)) {
        if (visit.startedAt - f.endedAt <= MERGE_GAP_MS) target = f;
        break;
      }
      if (isConfirmedVisit(f) || visit.startedAt - f.startedAt > MERGE_GAP_MS) break;
    }
    if (target) {
      target.endedAt = Math.max(target.endedAt, visit.endedAt);
      target.distanceM += visit.distanceM;
    } else fragments.push(visit);
  }
  const visits = fragments.filter(isConfirmedVisit);
  const day = dayKeyOf(startedAt);
  const isToday = day === dayKeyOf(now);
  const lastVisitEnd = legacyVisits.reduce((m, v) => Math.max(m, num(v?.endedAt)), startedAt);
  const running = Boolean(o.active) && isToday;
  const end =
    num(o.endedAt) || (o.active && !isToday ? lastVisitEnd : running ? now : lastVisitEnd);
  return {
    ...newDay(startedAt),
    status: running ? "running" : "finished",
    endedAt: running ? null : end,
    activeMs: running ? 0 : Math.max(0, end - startedAt),
    runningSince: running ? startedAt : null,
    lastSeenAt: running ? now : end,
    distanceM: num(o.distanceM),
    downM,
    upM,
    maxMps: num(o.maxMps),
    movingMs: num(o.pisteMs),
    liftMs: num(o.liftMs),
    visits,
  };
}

// ---------- persistence ----------

export type OutingStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function sanitizeDay(raw: unknown): OutingDay | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Partial<OutingDay>;
  if (typeof d.day !== "string" || !num(d.startedAt)) return null;
  const status: OutingStatus =
    d.status === "running" || d.status === "paused" ? d.status : "finished";
  return {
    ...newDay(d.startedAt as number),
    ...d,
    status,
    visits: Array.isArray(d.visits) ? d.visits : [],
    trace: Array.isArray(d.trace) ? d.trace : [],
  } as OutingDay;
}

/** Puts back legacy runs that an earlier migration dropped as scattered pieces. */
function repairLegacy(store: OutingStorage, j: OutingJournal, now: number): OutingJournal {
  if (j.legacyRepaired) return j;
  let raw: string | null = null;
  try {
    raw = store.getItem(LEGACY_OUTING_STORAGE_KEY);
  } catch {
    return j;
  }
  if (!raw) return j;
  let next: OutingJournal = { ...j, legacyRepaired: true };
  try {
    const legacy = migrateLegacyOuting(JSON.parse(raw), now);
    const d = legacy ? j.days[legacy.day] : null;
    if (legacy && d && d.startedAt === legacy.startedAt) {
      const missing = legacy.visits.filter(
        (v) =>
          !d.visits.some(
            (w) =>
              sameFeature(w, v) &&
              w.startedAt <= v.endedAt + MERGE_GAP_MS &&
              v.startedAt <= w.endedAt + MERGE_GAP_MS,
          ),
      );
      if (missing.length) {
        const visits = [...d.visits, ...missing].sort((a, b) => a.startedAt - b.startedAt);
        next = withDay(next, { ...d, visits });
      }
    }
  } catch {
    // Unreadable legacy data: nothing to repair.
  }
  saveJournal(store, next);
  return next;
}

export function loadJournal(
  store: OutingStorage | null,
  now: number,
  opts?: { deferRollover?: boolean },
): OutingJournal {
  const settle = (j: OutingJournal) => (opts?.deferRollover ? j : rollover(j, now));
  if (!store) return emptyJournal();
  let raw: string | null = null;
  try {
    raw = store.getItem(OUTINGS_STORAGE_KEY);
  } catch {
    return emptyJournal();
  }
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<OutingJournal>;
      const days: Record<string, OutingDay> = {};
      for (const v of Object.values(parsed.days ?? {})) {
        const d = sanitizeDay(v);
        if (d) days[d.day] = d;
      }
      const j: OutingJournal = {
        version: 1,
        days,
        suppressedDay: typeof parsed.suppressedDay === "string" ? parsed.suppressedDay : null,
      };
      const log = parsed.fixLog;
      if (log && typeof log.id === "string" && Number.isFinite(log.seq)) j.fixLog = log;
      if (parsed.legacyRepaired) j.legacyRepaired = true;
      return settle(repairLegacy(store, j, now));
    } catch {
      return emptyJournal();
    }
  }
  try {
    const legacy = store.getItem(LEGACY_OUTING_STORAGE_KEY);
    const d = legacy ? migrateLegacyOuting(JSON.parse(legacy), now) : null;
    const j: OutingJournal = d
      ? { ...withDay(emptyJournal(), d), legacyRepaired: true }
      : emptyJournal();
    saveJournal(store, j);
    return j;
  } catch {
    return emptyJournal();
  }
}

export function saveJournal(store: OutingStorage | null, j: OutingJournal): boolean {
  if (!store) return false;
  try {
    store.setItem(OUTINGS_STORAGE_KEY, JSON.stringify(j));
    return true;
  } catch {
    // Out of room: keep every day's numbers, drop the traces of older days.
    const days = { ...j.days };
    for (const d of listDays(j).slice(3)) days[d.day] = { ...d, trace: [] };
    try {
      store.setItem(OUTINGS_STORAGE_KEY, JSON.stringify({ ...j, days }));
      return true;
    } catch {
      return false;
    }
  }
}

// ---------- labels ----------

function dateOfKey(day: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12));
}

export function formatDayLabel(day: string, now: number): string {
  const today = dayKeyOf(now);
  if (day === today) return "Aujourd'hui";
  const diff = Math.round((dateOfKey(today).getTime() - dateOfKey(day).getTime()) / 86_400_000);
  if (diff === 1) return "Hier";
  const label = dateOfKey(day).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}),
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatDayDate(day: string): string {
  const label = dateOfKey(day).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatClock(ts: number): string {
  return new Date(ts)
    .toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: OUTING_TIME_ZONE })
    .replace(":", "h");
}

export function formatMeters(m: number): string {
  return String(Math.round(Math.max(0, m))).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " m";
}
