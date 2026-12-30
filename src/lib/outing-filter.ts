import { project } from "./geo.ts";
import type { OutingFix } from "./outings.ts";

/**
 * GPS cleaning for the daily outing: accuracy weighting, smoothing, spike
 * rejection and stop detection. Pure helpers plus a small in-memory state that
 * is never stored, so the saved outing format stays exactly the same.
 */

export type RawSample = {
  t: number;
  x: number;
  y: number;
  acc: number;
  speed: number;
  ele: number | null;
  fix: OutingFix;
};

export type SmoothPoint = {
  t: number;
  x: number;
  y: number;
  /** Median reported accuracy of the window (m). */
  acc: number;
  /** Speed estimated from smoothed positions (m/s), null until enough span. */
  v: number | null;
  ele: number | null;
  stopped: boolean;
  /** Speed from a straight-line fit over ~10 s (m/s). */
  vFit: number | null;
  /** Speed reported by the phone (m/s). */
  gps: number;
  /** Reported accuracy of the raw fix (m). */
  rawAcc: number;
  /** Smoothed position this one is compared with for movement. */
  refX: number;
  refY: number;
  refT: number;
  /** Raw fix, kept for matching and elevation. */
  fix: OutingFix;
};

export type FilterState = {
  raw: RawSample[];
  out: SmoothPoint[];
  stopped: boolean;
  stopX: number;
  stopY: number;
  lastT: number;
  lastEle: number | null;
  lastClimbT: number;
  climb: number;
  pendingSince: number | null;
};

/** Reported accuracy above which a position is ignored entirely (m). */
export const MAX_USABLE_ACCURACY_M = 60;
/** Gap after which the filter starts again. */
const RESET_GAP_MS = 60_000;
const RAW_KEEP_MS = 40_000;
const OUT_KEEP_MS = 40_000;

export function emptyFilter(): FilterState {
  return {
    raw: [],
    out: [],
    stopped: false,
    stopX: 0,
    stopY: 0,
    lastT: 0,
    lastEle: null,
    lastClimbT: 0,
    climb: 0,
    pendingSince: null,
  };
}

export function accuracyOf(fix: OutingFix): number {
  const a = fix.accuracy;
  return a != null && Number.isFinite(a) && a > 0 ? a : 15;
}

function weightOf(acc: number): number {
  const a = Math.max(3, acc);
  // Positions reported worse than 20 m count progressively less.
  const soft = a > 20 ? (20 / a) ** 2 : 1;
  return soft / (a * a);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = values.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Local linear fit of one coordinate against time, weighted, with one robust pass. */
function localLinear(pts: { dt: number; v: number; w: number }[], at: number): number {
  const fit = (ws: number[]) => {
    let sw = 0,
      st = 0,
      sv = 0,
      stt = 0,
      stv = 0;
    pts.forEach((p, i) => {
      const w = ws[i];
      sw += w;
      st += w * p.dt;
      sv += w * p.v;
      stt += w * p.dt * p.dt;
      stv += w * p.dt * p.v;
    });
    if (sw <= 0) return pts[0]?.v ?? 0;
    const den = sw * stt - st * st;
    if (Math.abs(den) < 1e-9) return sv / sw;
    const slope = (sw * stv - st * sv) / den;
    const intercept = (sv - slope * st) / sw;
    return intercept + slope * at;
  };
  const base = pts.map((p) => p.w);
  const first = fit(base);
  if (pts.length < 4) return first;
  // Refit with Huber-like weights from residuals of the first fit.
  let sw = 0,
    st = 0,
    sv = 0,
    stt = 0,
    stv = 0;
  pts.forEach((p, i) => {
    const w = base[i];
    sw += w;
    st += w * p.dt;
    sv += w * p.v;
    stt += w * p.dt * p.dt;
    stv += w * p.dt * p.v;
  });
  const den = sw * stt - st * st;
  const slope = Math.abs(den) < 1e-9 ? 0 : (sw * stv - st * sv) / den;
  const intercept = (sv - slope * st) / sw;
  const res = pts.map((p) => Math.abs(p.v - (intercept + slope * p.dt)));
  const scale = Math.max(2, 1.5 * median(res));
  const robust = pts.map((p, i) => (res[i] <= scale ? base[i] : (base[i] * scale) / res[i]));
  return fit(robust);
}


/** Speed (m/s) from a weighted straight-line fit of the raw fixes in a trailing window. */
function fitSpeed(raw: RawSample[], t: number, spanMs: number): number | null {
  const win = raw.filter((r) => r.t <= t && t - r.t <= spanMs);
  if (win.length < 3 || win[win.length - 1].t - win[0].t < 3000) return null;
  const slope = (vals: number[]) => {
    let sw = 0, st = 0, sv = 0, stt = 0, stv = 0;
    win.forEach((r, i) => {
      const w = weightOf(r.acc);
      const dt = (r.t - t) / 1000;
      sw += w; st += w * dt; sv += w * vals[i]; stt += w * dt * dt; stv += w * dt * vals[i];
    });
    const den = sw * stt - st * st;
    return Math.abs(den) < 1e-9 ? 0 : (sw * stv - st * sv) / den;
  };
  return Math.hypot(slope(win.map((r) => r.x)), slope(win.map((r) => r.y)));
}

export type PushResult = {
  state: FilterState;
  /** Points that became final (enough later fixes arrived), in order. */
  ready: SmoothPoint[];
  /** Climb rate from GPS altitude (m/s), for matching hints. */
  climb: number;
};


/**
 * Adds a raw fix and returns its smoothed point straight away, using only the
 * fixes received so far (no delay, so nothing is lost if the app closes).
 */
export function pushFix(prev: FilterState | null, fix: OutingFix): PushResult {
  const acc = accuracyOf(fix);
  let st = prev ?? emptyFilter();
  if (st.lastT && (fix.now - st.lastT > RESET_GAP_MS || fix.now < st.lastT - 1000)) {
    st = { ...emptyFilter(), pendingSince: st.pendingSince };
  }
  if (acc > MAX_USABLE_ACCURACY_M) return { state: st, ready: [], climb: st.climb };
  // Duplicates faster than ~1 per second add nothing.
  const lastRaw = st.raw[st.raw.length - 1];
  if (lastRaw && fix.now - lastRaw.t < 700) return { state: st, ready: [], climb: st.climb };

  const p = project(fix.lon, fix.lat);
  let climb = st.climb;
  const ele = fix.ele != null && Number.isFinite(fix.ele) ? fix.ele : null;
  if (ele != null && st.lastEle != null && fix.now - st.lastClimbT >= 4000) {
    climb = (ele - st.lastEle) / ((fix.now - st.lastClimbT) / 1000);
  }
  const raw = [...st.raw, { t: fix.now, x: p.x, y: p.y, acc, speed: fix.speedMps, ele, fix }];
  const next: FilterState = {
    ...st,
    raw: raw.filter((r) => fix.now - r.t <= RAW_KEEP_MS),
    lastT: fix.now,
    climb,
    lastEle: ele != null && (!st.lastEle || fix.now - st.lastClimbT >= 4000) ? ele : st.lastEle,
    lastClimbT:
      ele != null && (st.lastEle == null || fix.now - st.lastClimbT >= 4000) ? fix.now : st.lastClimbT,
    pendingSince: st.pendingSince ?? fix.now,
  };
  return finalize(next, fix.now);
}

/** Finalises every pending point (end of a batch, pause, finish, app hidden). */
export function flushFilter(st: FilterState | null): { state: FilterState; ready: SmoothPoint[] } {
  if (!st) return { state: emptyFilter(), ready: [] };
  return { state: st, ready: [] };
}

function smoothTrailing(raw: RawSample[], t: number, spanMs: number) {
  const win = raw.filter((r) => r.t <= t && t - r.t <= spanMs);
  if (win.length === 0) return null;
  const px = win.map((r) => ({ dt: (r.t - t) / 1000, v: r.x, w: weightOf(r.acc) }));
  const py = win.map((r) => ({ dt: (r.t - t) / 1000, v: r.y, w: weightOf(r.acc) }));
  return {
    x: localLinear(px, 0),
    y: localLinear(py, 0),
    acc: median(win.map((r) => r.acc)),
    n: win.length,
  };
}

function finalize(
  st: FilterState,
  untilT: number,
): { state: FilterState; ready: SmoothPoint[]; climb: number } {
  const done = new Set(st.out.map((o) => o.t));
  const ready: SmoothPoint[] = [];
  let cur = st;
  for (const r of st.raw) {
    if (r.t > untilT) break;
    if (done.has(r.t)) continue;
    if (cur.out.some((o) => o.t === r.t) || ready.some((o) => o.t === r.t)) continue;
    const prevOut = [...cur.out, ...ready].pop() ?? null;
    const spanS = prevOut ? (r.t - prevOut.t) / 1000 : 2;
    // Trailing window: only fixes up to this one.
    const sm = smoothTrailing(cur.raw, r.t, Math.max(5000, Math.min(10_000, spanS * 2500)));
    if (!sm) continue;
    const pt = classify(cur, r, sm, [...cur.out, ...ready]);
    cur = pt.state;
    ready.push(pt.point);
  }
  const out = [...cur.out, ...ready].filter((o) => cur.lastT - o.t <= OUT_KEEP_MS);
  return { state: { ...cur, out }, ready, climb: cur.climb };
}

const STOP_WINDOW_MS = 16_000;
const STOP_MIN_SPAN_MS = 9_000;

function classify(
  st: FilterState,
  r: RawSample,
  sm: { x: number; y: number; acc: number },
  outs: SmoothPoint[],
): { state: FilterState; point: SmoothPoint } {
  // Window of smoothed points around r.t for stop detection.
  const win = outs.filter((o) => r.t - o.t <= STOP_WINDOW_MS);
  let stopped = st.stopped;
  let stopX = st.stopX;
  let stopY = st.stopY;
  const noise = Math.max(6, sm.acc * 1.1);
  if (win.length >= 3 && r.t - win[0].t >= STOP_MIN_SPAN_MS) {
    const xs = [...win.map((o) => o.x), sm.x];
    const ys = [...win.map((o) => o.y), sm.y];
    const cx = median(xs);
    const cy = median(ys);
    // Spread: how far the smoothed positions wander from their centre.
    const spread = Math.max(...xs.map((x, i) => Math.hypot(x - cx, ys[i] - cy)));
    // Net travel: distance between the first and last thirds of the window.
    const k = Math.max(1, Math.floor(win.length / 3));
    const ax = median(win.slice(0, k).map((o) => o.x));
    const ay = median(win.slice(0, k).map((o) => o.y));
    const net = Math.hypot(sm.x - ax, sm.y - ay);
    const spanS = (r.t - win[0].t) / 1000;
    const stillRadius = Math.max(7, noise * 1.3);
    if (!stopped) {
      if (spread < stillRadius && net < Math.max(6, spanS * 0.45)) {
        stopped = true;
        stopX = cx;
        stopY = cy;
      }
    } else {
      const away = Math.hypot(sm.x - stopX, sm.y - stopY);
      if (away > Math.max(12, noise * 2)) stopped = false;
    }
  } else if (!win.length) {
    stopped = false;
  }

  // Reference point for movement: previous smoothed point, at least ~3 s back.
  let ref = outs[outs.length - 1] ?? null;
  for (let i = outs.length - 1; i >= 0; i--) {
    ref = outs[i];
    if (r.t - outs[i].t >= 3000) break;
  }
  // Speed from smoothed positions over ~4 s or more (longer when fixes are sparse).
  let v: number | null = null;
  {
    let a: SmoothPoint | null = null;
    for (let i = outs.length - 1; i >= 0; i--) {
      const dt = r.t - outs[i].t;
      if (dt > 15_000) break;
      if (dt >= 7000) {
        a = outs[i];
        if (dt >= 9000) break;
      }
    }
    if (!a) {
      for (let i = outs.length - 1; i >= 0; i--) {
        const dt = r.t - outs[i].t;
        if (dt > 15_000) break;
        if (dt >= 3000) a = outs[i];
      }
    }
    if (a) {
      let len = 0;
      let prevP = a;
      for (const o of outs) {
        if (o.t <= a.t) continue;
        len += Math.hypot(o.x - prevP.x, o.y - prevP.y);
        prevP = o;
      }
      len += Math.hypot(sm.x - prevP.x, sm.y - prevP.y);
      const chord = Math.hypot(sm.x - a.x, sm.y - a.y);
      // Along the path, but a zigzag of noise is not extra speed.
      v = Math.min(len, chord * 1.15 + 2) / ((r.t - a.t) / 1000);
    }
  }

  const point: SmoothPoint = {
    t: r.t,
    x: sm.x,
    y: sm.y,
    acc: sm.acc,
    v,
    ele: r.ele,
    stopped,
    vFit: fitSpeed(st.raw, r.t, 14_000),
    gps: r.speed,
    rawAcc: r.acc,
    refX: ref ? ref.x : sm.x,
    refY: ref ? ref.y : sm.y,
    refT: ref ? ref.t : r.t,
    fix: r.fix,
  };
  return { state: { ...st, stopped, stopX, stopY }, point };
}

/** Robust top speed: median of 3 consecutive estimates, capped at 130 km/h. */
export function robustSpeed(points: SmoothPoint[], i: number): number | null {
  const p = points[i];
  if (!p) return null;
  if (p.rawAcc > 25) {
    // Poorly located positions: only a speed confirmed over a long window counts.
    const win = points.filter((q) => q.t <= p.t && p.t - q.t <= 20_000);
    if (win.length < 4 || p.t - win[0].t < 15_000) return null;
    const vs = win.map((q) => q.vFit).filter((x): x is number => x != null && Number.isFinite(x));
    if (vs.length < 4) return null;
    // The slowest estimates of the window: a noisy burst cannot raise it.
    vs.sort((a, b) => a - b);
    return Math.min(vs[Math.floor(vs.length * 0.25)], 36.1);
  }
  const pick = (q: SmoothPoint | undefined) => (q ? (q.vFit ?? q.v) : null);
  const v = pick(p);
  if (v == null) return null;
  const around = [pick(points[i - 1]), v, pick(points[i + 1])].filter(
    (x): x is number => x != null && Number.isFinite(x),
  );
  let m = around.length >= 2 ? median(around) : v;
  // The phone's own speed readings over the same ~10 s, median, bound the estimate.
  const gps = points
    .filter((q) => q.t <= p.t && p.t - q.t <= 10_000)
    .map((q) => q.gps)
    .filter((g) => Number.isFinite(g) && g > 0);
  if (gps.length >= 3) m = Math.min(m, median(gps) * 1.05 + 0.3);
  else if (p.rawAcc > 25) {
    // The phone drops its speed reading when accuracy is poor: trust only a
    // longer fit, which noise inflates less.
    const longer = points
      .filter((q) => q.t <= p.t && p.t - q.t <= 6_000)
      .map((q) => q.v)
      .filter((x): x is number => x != null);
    if (longer.length) m = Math.min(m, median(longer));
  }
  return Math.min(m, 36.1);
}
