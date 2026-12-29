import { isValidOutingSample } from "./friend-status.ts";
import { haversine, project } from "./geo.ts";
import { liftSpecFor } from "./lift-specs.ts";
import {
  relatedSegmentIds,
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

type Anchor = { lon: number; lat: number; ts: number };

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
  trace: TracePoint[];
  anchor: Anchor | null;
  eleRef: { ele: number; src: string } | null;
};

export type OutingJournal = {
  version: 1;
  days: Record<string, OutingDay>;
  /** Day the skier deleted while it was today: don't auto-start it again. */
  suppressedDay: string | null;
};

export type OutingFix = {
  now: number;
  lon: number;
  lat: number;
  speedMps: number;
  accuracy?: number | null;
  ele?: number | null;
  match: Match | null;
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
  return withDay(base, { ...stopClock(d, now, "paused"), lastSeenAt: now });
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
  return v.distanceM >= min;
}

const MERGE_GAP_MS = 90_000;

function trackVisit(d: OutingDay, m: Match | null, now: number, moved: number): OutingDay {
  if (!isNamedFeature(m)) return d;
  const last = d.visits[d.visits.length - 1];
  if (last && sameFeature(last, m) && now - last.endedAt <= MERGE_GAP_MS) {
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
  if (isConfirmedVisit(c))
    return { ...d, visits: [...d.visits, c], candidate: null, challenger: null };
  return { ...d, candidate: c, challenger: ch };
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

export function recordOnDay(d: OutingDay, fix: OutingFix): OutingDay {
  if (d.status !== "running") return d;
  const acc = fix.accuracy;
  if (acc != null && Number.isFinite(acc) && acc > 25) return d;
  const here: Anchor = { lon: fix.lon, lat: fix.lat, ts: fix.now };
  const prev = d.anchor;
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
  if (fix.speedMps < MOVING_MPS && distM < jitter && dtMs < 6000) return d;
  const moving = fix.speedMps >= MOVING_MPS || (distM >= jitter && implied >= MOVING_MPS);
  const moved = moving && distM > 1.5 ? distM : 0;

  let next: OutingDay = {
    ...d,
    anchor: here,
    lastSeenAt: fix.now,
    distanceM: d.distanceM + (isLift ? 0 : moved),
    movingMs: d.movingMs + (!isLift && moving ? dtMs : 0),
    liftMs: d.liftMs + (isLift ? dtMs : 0),
    maxMps: isPiste ? Math.max(d.maxMps, fix.speedMps) : d.maxMps,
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

  next = trackVisit(next, fix.match, fix.now, moved);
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
  const here: Anchor = { lon: fix.lon, lat: fix.lat, ts: fix.now };
  if (!isNamedFeature(fix.match)) {
    return { probe: { ...base, last: here }, start: false };
  }
  const prev = base.last;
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
    return { journal: withDay(base, recordOnDay(newDay(fix.now), fix)), probe: null };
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
  const visits: OutingVisit[] = [];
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
    if (!isConfirmedVisit(visit)) continue;
    const last = visits[visits.length - 1];
    if (last && sameFeature(last, visit) && visit.startedAt - last.endedAt <= MERGE_GAP_MS) {
      last.endedAt = visit.endedAt;
      last.distanceM += visit.distanceM;
    } else visits.push(visit);
  }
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

export function loadJournal(store: OutingStorage | null, now: number): OutingJournal {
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
      return rollover(
        {
          version: 1,
          days,
          suppressedDay: typeof parsed.suppressedDay === "string" ? parsed.suppressedDay : null,
        },
        now,
      );
    } catch {
      return emptyJournal();
    }
  }
  try {
    const legacy = store.getItem(LEGACY_OUTING_STORAGE_KEY);
    const d = legacy ? migrateLegacyOuting(JSON.parse(legacy), now) : null;
    const j = d ? withDay(emptyJournal(), d) : emptyJournal();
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
