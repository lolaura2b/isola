import {
  emptyOnlineMatcher,
  matchTrack,
  stepOnlineMatcher,
  type MatchedPoint,
  type MatcherInput,
  type OnlineMatcherState,
} from "./map-matcher.ts";
import { segmentById, type Match } from "./network.ts";
import {
  pushFix,
  robustSpeed,
  type FilterState,
  type SmoothPoint,
} from "./outing-filter.ts";
import {
  recordFix,
  type AutoStartProbe,
  type OutingFix,
  type OutingJournal,
} from "./outings.ts";

/** Turns raw GPS fixes into cleaned, HMM map-matched fixes before they are counted. */

export type CleanState = {
  filter: FilterState | null;
  probe: AutoStartProbe | null;
  prevMatchSegId: string | null;
  /** Recent smoothed points, to judge the top speed on neighbours. */
  recent: SmoothPoint[];
  /** Online/cross-batch HMM beam state. */
  matcher: OnlineMatcherState;
};

export function emptyCleanState(): CleanState {
  return {
    filter: null,
    probe: null,
    prevMatchSegId: null,
    recent: [],
    matcher: emptyOnlineMatcher(),
  };
}

function matchFromPoint(mp: MatchedPoint): Match | null {
  if (!mp.segId) return null;
  const seg = segmentById(mp.segId);
  if (!seg) return null;
  return {
    segId: seg.id,
    name: seg.name,
    kind: seg.kind,
    difficulty: seg.difficulty,
    aerialway: seg.aerialway,
    distanceM: mp.distM,
    near: mp.distM > 32,
  };
}

function toMatcherInput(p: SmoothPoint, climbMps: number): MatcherInput {
  const speed = p.stopped ? 0 : (p.v ?? p.fix.speedMps);
  return {
    t: p.t,
    x: p.x,
    y: p.y,
    acc: p.acc,
    speedMps: speed,
    climbMps,
    vx: p.x - p.refX,
    vy: p.y - p.refY,
    stopped: p.stopped,
    ele: p.ele,
  };
}

function matchedToFix(
  mp: MatchedPoint,
  src: SmoothPoint | null,
  topV: number | null,
): OutingFix {
  const match = matchFromPoint(mp);
  if (mp.bridged || !src) {
    return {
      now: mp.t,
      lon: mp.lon,
      lat: mp.lat,
      speedMps: 6,
      accuracy: 8,
      ele: mp.ele,
      match,
      synthetic: true,
    };
  }
  const raw = src.fix;
  const speed = mp.stopped ? 0 : (src.v ?? raw.speedMps);
  return {
    now: mp.t,
    lon: mp.lon,
    lat: mp.lat,
    speedMps: speed,
    accuracy: src.acc,
    ele: mp.ele ?? raw.ele ?? null,
    match,
    clean: {
      x: mp.x,
      y: mp.y,
      refX: mp.x - (src.x - src.refX),
      refY: mp.y - (src.y - src.refY),
      refT: src.refT,
      stopped: mp.stopped,
      v: src.v,
      topV,
      gpsV: raw.speedMps,
      phoneV: raw.reportedSpeedMps,
    },
  };
}

/**
 * Live 1-by-1 cleaning + online Viterbi matching (foreground GPS).
 */
export function cleanAndRecord(
  journal: OutingJournal,
  st: CleanState,
  fix: OutingFix,
): { journal: OutingJournal; state: CleanState } {
  const res = pushFix(st.filter, fix);
  let j = journal;
  let probe = st.probe;
  let matcher = st.matcher ?? emptyOnlineMatcher();
  let prevMatchSegId = st.prevMatchSegId;
  const all = [...st.recent, ...res.ready];

  for (let i = st.recent.length; i < all.length; i++) {
    const p = all[i];
    const topV = robustSpeed(all, i);
    const step = stepOnlineMatcher(matcher, toMatcherInput(p, res.climb));
    matcher = step.state;
    for (const mp of step.points) {
      const outFix = matchedToFix(mp, mp.bridged ? null : p, mp.bridged ? null : topV);
      prevMatchSegId = outFix.match?.segId ?? null;
      const rec = recordFix(j, outFix, probe);
      j = rec.journal;
      probe = rec.probe;
    }
  }

  return {
    journal: j,
    state: {
      filter: res.state,
      probe,
      prevMatchSegId,
      recent: all.slice(-12),
      matcher,
    },
  };
}

/**
 * Batch cleaning + full whole-batch Viterbi matching (Android fix-log replay & simulations).
 */
export function cleanAndMatchBatch(
  journal: OutingJournal,
  st: CleanState,
  fixes: readonly OutingFix[],
): { journal: OutingJournal; state: CleanState; matched: MatchedPoint[] } {
  if (fixes.length === 0) return { journal, state: st, matched: [] };

  let filter = st.filter;
  const smoothed: SmoothPoint[] = [];
  const climbs: number[] = [];

  for (const fix of fixes) {
    const res = pushFix(filter, fix);
    filter = res.state;
    for (const p of res.ready) {
      smoothed.push(p);
      climbs.push(res.climb);
    }
  }

  if (smoothed.length === 0) {
    return { journal, state: { ...st, filter }, matched: [] };
  }

  const all = [...st.recent, ...smoothed];
  const baseIdx = st.recent.length;
  const topVs: (number | null)[] = new Array(smoothed.length);
  const inputs: MatcherInput[] = new Array(smoothed.length);

  for (let k = 0; k < smoothed.length; k++) {
    topVs[k] = robustSpeed(all, baseIdx + k);
    inputs[k] = toMatcherInput(smoothed[k], climbs[k]);
  }

  const matcher = st.matcher ?? emptyOnlineMatcher();
  const { points, endBeam } = matchTrack(inputs, {
    initBeam: matcher.beam.length > 0 ? matcher.beam : null,
    bridgeGaps: true,
  });

  // Map non-bridged matched points back to their smoothed source by index.
  let j = journal;
  let probe = st.probe;
  let prevMatchSegId = st.prevMatchSegId;
  let srcIdx = 0;

  for (const mp of points) {
    let src: SmoothPoint | null = null;
    let topV: number | null = null;
    if (!mp.bridged) {
      while (srcIdx < smoothed.length && smoothed[srcIdx].t < mp.t) srcIdx++;
      if (srcIdx < smoothed.length && smoothed[srcIdx].t === mp.t) {
        src = smoothed[srcIdx];
        topV = topVs[srcIdx];
        srcIdx++;
      }
    }
    const outFix = matchedToFix(mp, src, topV);
    prevMatchSegId = outFix.match?.segId ?? null;
    const rec = recordFix(j, outFix, probe);
    j = rec.journal;
    probe = rec.probe;
  }

  const lastPt = points[points.length - 1] ?? matcher.last;
  return {
    journal: j,
    state: {
      filter,
      probe,
      prevMatchSegId,
      recent: all.slice(-12),
      matcher: { beam: endBeam, last: lastPt },
    },
    matched: points,
  };
}

/** Nothing is held back: every fix is counted as soon as it arrives. */
export function flushClean(
  journal: OutingJournal,
  st: CleanState,
): { journal: OutingJournal; state: CleanState } {
  return { journal, state: st };
}
