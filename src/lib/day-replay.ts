import type { OfficialTracePoint } from "../data/official-map-traces.ts";
import { officialTrace } from "./official-map-snap.ts";
import { OFFICIAL_MAP_HEIGHT, OFFICIAL_MAP_WIDTH } from "./official-map-warp.ts";
import type { OutingDay, OutingVisit } from "./outings.ts";

/** Gaps >= 15 min get a visible "Pause" bubble on the map. */
export const LONG_PAUSE_MS = 15 * 60 * 1000;
/** Gaps >= 2 min get a brief beat between visits. */
export const SHORT_PAUSE_MS = 2 * 60 * 1000;
/** Straight-line connector glide when trace endpoints are further apart than this (map px). */
export const GLIDE_MIN_PX = 14;

export const INTRO_DURATION_SEC = 1.8;
export const OUTRO_DURATION_SEC = 2.8;

export const REPLAY_SPEED_MIN = 0.5;
export const REPLAY_SPEED_MAX = 4;
export const REPLAY_SPEED_DEFAULT = 1;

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

export type ReplayVisitStep = {
  kind: "visit";
  visit: OutingVisit;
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
    out.push(
      out[i - 1] + Math.hypot(trace[i][0] - trace[i - 1][0], trace[i][1] - trace[i - 1][1]),
    );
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
  day: Pick<OutingDay, "day" | "visits" | "startedAt" | "endedAt" | "lastSeenAt">,
  traceLookup: TraceLookup = officialTrace,
): DayReplayTimeline | null {
  const ordered = day.visits
    .map((visit, idx) => ({ visit, idx }))
    .sort(
      (a, b) =>
        a.visit.startedAt - b.visit.startedAt ||
        a.visit.endedAt - b.visit.endedAt ||
        a.idx - b.idx,
    );

  const valid: {
    visit: OutingVisit;
    trace: readonly OfficialTracePoint[];
    cumLengths: number[];
    totalLength: number;
  }[] = [];
  let skippedVisits = 0;

  for (const { visit } of ordered) {
    const trace = traceLookup(visit.segId);
    if (!trace || trace.length < 2) {
      skippedVisits++;
      continue;
    }
    const cumLengths = traceCumLengths(trace);
    const totalLength = cumLengths[cumLengths.length - 1] || 0;
    valid.push({ visit, trace, cumLengths, totalLength });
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
      if (pxDist >= GLIDE_MIN_PX) {
        const dur = clamp(pxDist / 280, 0.35, 1.0);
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
      activeStep.visit.startedAt +
      (activeStep.visit.endedAt - activeStep.visit.startedAt) * localF;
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
    const clockMs =
      activeStep.startedAt + (activeStep.endedAt - activeStep.startedAt) * localF;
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
  const x = activeStep.from.x + dx * localF;
  const y = activeStep.from.y + dy * localF;
  const clockMs =
    activeStep.startedAt + (activeStep.endedAt - activeStep.startedAt) * localF;
  return {
    tSec,
    progress,
    phase: "active",
    phaseProgress:
      (tSec - timeline.introEndSec) /
      Math.max(0.001, timeline.activeEndSec - timeline.introEndSec),
    x,
    y,
    dirX: dx / dist,
    dirY: dy / dist,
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
