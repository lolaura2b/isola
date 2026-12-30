import { unproject } from "./geo.ts";
import { matchHere } from "./network.ts";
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

/** Turns raw GPS fixes into cleaned fixes before they are counted in the outing. */

export type CleanState = {
  filter: FilterState | null;
  probe: AutoStartProbe | null;
  prevMatchSegId: string | null;
  /** Recent smoothed points, to judge the top speed on neighbours. */
  recent: SmoothPoint[];
};

export function emptyCleanState(): CleanState {
  return { filter: null, probe: null, prevMatchSegId: null, recent: [] };
}

function toFix(p: SmoothPoint, topV: number | null, st: CleanState): OutingFix {
  const ll = unproject(p.x, p.y);
  const raw = p.fix;
  const speed = p.stopped ? 0 : (p.v ?? raw.speedMps);
  const match = matchHere(ll.lon, ll.lat, {
    speedMps: speed,
    climbMps: 0,
    prevSegId: st.prevMatchSegId,
  });
  st.prevMatchSegId = match?.segId ?? null;
  return {
    now: p.t,
    lon: ll.lon,
    lat: ll.lat,
    speedMps: speed,
    accuracy: p.acc,
    ele: raw.ele ?? null,
    match,
    clean: {
      x: p.x,
      y: p.y,
      refX: p.refX,
      refY: p.refY,
      refT: p.refT,
      stopped: p.stopped,
      v: p.v,
      topV,
      gpsV: raw.speedMps,
    },
  };
}

function apply(
  journal: OutingJournal,
  st: CleanState,
  points: SmoothPoint[],
): { journal: OutingJournal; state: CleanState } {
  let j = journal;
  const all = [...st.recent, ...points];
  for (let i = st.recent.length; i < all.length; i++) {
    const fix = toFix(all[i], robustSpeed(all, i), st);
    const res = recordFix(j, fix, st.probe);
    j = res.journal;
    st.probe = res.probe;
  }
  return { journal: j, state: { ...st, recent: all.slice(-12) } };
}

export function cleanAndRecord(
  journal: OutingJournal,
  st: CleanState,
  fix: OutingFix,
): { journal: OutingJournal; state: CleanState } {
  const res = pushFix(st.filter, fix);
  const next = { ...st, filter: res.state };
  return apply(journal, next, res.ready);
}

/** Nothing is held back: every fix is counted as soon as it arrives. */
export function flushClean(
  journal: OutingJournal,
  st: CleanState,
): { journal: OutingJournal; state: CleanState } {
  return { journal, state: st };
}
