import { isTravelReversed } from "./direction-arrows.ts";
import { sanitizeGpsSpeed } from "./friend-status.ts";
import { haversine, project, unproject } from "./geo.ts";
import * as N from "./network.ts";
import { cleanAndRecord, emptyCleanState, type CleanState } from "./outing-clean.ts";
import {
  emptyJournal,
  recapOf,
  recordFix,
  startOrResume,
  type OutingDay,
  type OutingFix,
  type OutingJournal,
} from "./outings.ts";

/**
 * Simulated ski days used to measure the outing recap (tests only).
 * A skier follows routes planned on the domain; GPS noise is added.
 */

export type LL = { lon: number; lat: number; ele: number };
export type Leg = ["stop", number] | ["link", LL[], string, string];

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function gauss(r: () => number) {
  const u = Math.max(1e-9, r());
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function eleAt(s: N.Segment, lon: number, lat: number) {
  let best = Infinity;
  let ele = s.coords[0][2];
  const p = project(lon, lat);
  for (const c of s.coords) {
    const q = project(c[0], c[1]);
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < best) {
      best = d;
      ele = c[2];
    }
  }
  return ele;
}

const WAYPOINTS = [
  "Front de Neige",
  "Mercantour",
  "Valette",
  "Lombarde",
  "Méné",
  "Roubines",
  "Pélevos",
  "Combe Grosse",
  "Saint-Sauveur",
  "Merlier",
  "Front de Neige",
];

/** A full day across the domain, with a lunch break in the middle. */
export function buildDay(lunchS = 25 * 60): Leg[] {
  const cat = N.catalog;
  const find = (n: string) => cat.find((c) => c.name === n)!;
  const legs: Leg[] = [];
  for (let i = 1; i < WAYPOINTS.length; i++) {
    const a = i === 1 ? N.departureOf(find(WAYPOINTS[0])) : N.arrivalOf(find(WAYPOINTS[i - 1]));
    const b = N.arrivalOf(find(WAYPOINTS[i]));
    const rt = N.routePieces(a.lon, a.lat, b.lon, b.lat, 150);
    if (!rt) continue;
    for (const p of rt.pieces) {
      const s = N.segmentById(p.segId)!;
      const coords = p.coords.map(([lon, lat]) => ({ lon, lat, ele: eleAt(s, lon, lat) }));
      legs.push(["link", coords, s.kind, s.kind + ":" + s.name]);
    }
    if (i === 5 && lunchS > 0) legs.push(["stop", lunchS]);
  }
  return legs;
}

function resample(pts: LL[], step: number) {
  const out: { x: number; y: number; ele: number }[] = [];
  const P = pts.map((p) => ({ ...project(p.lon, p.lat), ele: p.ele }));
  let carry = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1];
    const b = P[i];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = carry; d < L; d += step) {
      const k = d / L;
      out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, ele: a.ele + (b.ele - a.ele) * k });
    }
    carry = (carry - L) % step;
    if (carry < 0) carry += step;
  }
  if (P.length) out.push(P[P.length - 1]);
  return out;
}

export type Truth = { t: number; x: number; y: number; ele: number; leg: string; speed: number };
export type SimFix = { t: number; lon: number; lat: number; acc: number; speed: number; alt: number };
export type SimOpts = { sigma: number; acc: number; dtS: number; seed: number };

export function simulate(legs: Leg[], o: SimOpts) {
  const r = rng(o.seed);
  const truth: Truth[] = [];
  let t = Date.parse("2026-12-30T09:30:00+01:00");
  let last: { x: number; y: number; ele: number } | null = null;
  for (const leg of legs) {
    if (leg[0] === "stop") {
      for (let s = 0; s < leg[1] && last; s += o.dtS) {
        truth.push({ t, x: last.x, y: last.y, ele: last.ele, leg: "stop", speed: 0 });
        t += o.dtS * 1000;
      }
      continue;
    }
    const kind = leg[3].split(":")[0];
    const sp = kind === "lift" ? 4 : kind === "link" ? 1.5 : 8;
    for (const p of resample(leg[1], Math.max(2, sp * o.dtS))) {
      truth.push({ t, ...p, leg: kind === "link" ? "piste:" + leg[3] : leg[3], speed: sp });
      last = p;
      t += o.dtS * 1000;
    }
  }
  const fixes: SimFix[] = [];
  let nx = 0;
  let ny = 0;
  let na = 0;
  const rho = 0.6;
  for (const p of truth) {
    nx = rho * nx + Math.sqrt(1 - rho * rho) * gauss(r) * o.sigma;
    ny = rho * ny + Math.sqrt(1 - rho * rho) * gauss(r) * o.sigma;
    na = rho * na + Math.sqrt(1 - rho * rho) * gauss(r) * o.sigma * 1.8;
    const ll = unproject(p.x + nx, p.y + ny);
    const sp = p.speed === 0 ? 0 : Math.max(0, p.speed + gauss(r) * 0.4);
    fixes.push({ t: p.t, lon: ll.lon, lat: ll.lat, acc: o.acc, speed: sp, alt: p.ele + na });
  }
  return { truth, fixes };
}

export function truthStats(truth: Truth[]) {
  let dist = 0;
  let maxS = 0;
  for (let i = 1; i < truth.length; i++) {
    const a = truth[i - 1];
    const b = truth[i];
    if (!b.leg.startsWith("lift")) dist += Math.hypot(b.x - a.x, b.y - a.y);
    maxS = Math.max(maxS, b.speed);
  }
  const seq: string[] = [];
  for (const p of truth) if (p.leg !== "stop" && seq[seq.length - 1] !== p.leg) seq.push(p.leg);
  let descents = 0;
  let prevK = "";
  for (const s of seq) {
    const k = s.split(":")[0];
    if (k === "piste" && prevK !== "piste") descents++;
    prevK = k;
  }
  return { dist, maxS, descents, lifts: seq.filter((s) => s.startsWith("lift")).length };
}

/** Same conversion as the Android fix-log replay. */
function toFixes(fixes: SimFix[]): OutingFix[] {
  const out: OutingFix[] = [];
  let prev: OutingFix | null = null;
  for (const f of fixes) {
    const acc = f.acc ?? 15;
    let speed = sanitizeGpsSpeed(f.speed, acc);
    let climbMps = 0;
    let prevMatch: OutingFix["match"] = null;
    if (prev) {
      const dtMs = Math.max(200, f.t - prev.now);
      const distM = haversine(prev.lon, prev.lat, f.lon, f.lat);
      if (acc <= 25 && speed === 0 && dtMs > 500 && distM > Math.max(8, acc * 0.6) && distM < 200)
        speed = sanitizeGpsSpeed(distM / (dtMs / 1000), acc);
      if (prev.ele != null && dtMs > 1000 && dtMs <= 60_000) climbMps = (f.alt - prev.ele) / (dtMs / 1000);
      if (dtMs <= 60_000) prevMatch = prev.match;
    }
    const match = N.matchHere(f.lon, f.lat, { speedMps: speed, climbMps, prevSegId: prevMatch?.segId ?? null });
    const fix: OutingFix = { now: f.t, lon: f.lon, lat: f.lat, speedMps: speed, accuracy: acc, ele: f.alt, match };
    prev = fix;
    out.push(fix);
  }
  return out;
}

export type Mode = "before" | "after";

export function runRecap(fixes: SimFix[], mode: Mode): OutingDay {
  let j: OutingJournal = emptyJournal();
  j = startOrResume(j, fixes[0].t - 1000);
  let probe = null;
  let st: CleanState = emptyCleanState();
  for (const fix of toFixes(fixes)) {
    if (mode === "before") {
      const res = recordFix(j, fix, probe);
      j = res.journal;
      probe = res.probe;
    } else {
      const res = cleanAndRecord(j, { ...st, probe: st.probe ?? probe }, fix);
      j = res.journal;
      st = res.state;
    }
  }
  return Object.values(j.days)[0];
}

export function recap(day: OutingDay) {
  return recapOf(day, day.lastSeenAt);
}

/** Android fix log keeps at most one fix every 1.8 s. */
export function logSample(fixes: SimFix[], minGapMs = 1800): SimFix[] {
  const out: SimFix[] = [];
  for (const f of fixes) if (!out.length || f.t - out[out.length - 1].t >= minGapMs) out.push(f);
  return out;
}

/**
 * v1.6 adaptive background sampling: 1 s while skiing, 5 s on a lift,
 * 10 s when stationary, 45 s when asleep (still for more than 3 min).
 */
export function adaptiveSample(fixes: SimFix[], truth: Truth[]): SimFix[] {
  const out: SimFix[] = [];
  let stillSince: number | null = null;
  for (let i = 0; i < fixes.length; i++) {
    const leg = truth[i].leg;
    if (leg === "stop") stillSince ??= truth[i].t;
    else stillSince = null;
    let interval = 1000;
    if (leg.startsWith("lift")) interval = 5000;
    if (stillSince != null) interval = truth[i].t - stillSince >= 180_000 ? 45_000 : 10_000;
    interval = Math.max(interval, 1800);
    if (!out.length || fixes[i].t - out[out.length - 1].t >= interval) out.push(fixes[i]);
  }
  return out;
}

export { isTravelReversed };
