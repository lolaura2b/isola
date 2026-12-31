import { isTravelReversed } from "./direction-arrows.ts";
import { haversine, project, unproject } from "./geo.ts";
import { resort, routePieces, segmentById, type Segment } from "./network.ts";

/**
 * Whole-day HMM / Viterbi map matcher over the Isola 2000 piste & lift graph.
 *
 * Enforces:
 * - emission from distance & GPS accuracy + lift/piste speed, climb & heading alignment;
 * - topology: lifts can only be entered near their bottom and exited near their top;
 *   piste switches require spatial/junction proximity;
 * - monotonicity: progress along a piste is strictly downhill, along a lift strictly uphill;
 * - gap bridging along the domain routing graph (up to 15 min).
 */

export type MatcherInput = {
  t: number;
  x: number;
  y: number;
  acc: number;
  speedMps: number;
  climbMps: number;
  vx: number;
  vy: number;
  stopped: boolean;
  ele?: number | null;
};

export type MatchedPoint = {
  t: number;
  segId: string | null;
  kind: "piste" | "lift" | null;
  name: string | null;
  alongM: number;
  fraction: number;
  x: number;
  y: number;
  lon: number;
  lat: number;
  distM: number;
  ele: number | null;
  stopped: boolean;
  bridged?: boolean;
};

type SegPt = {
  x: number;
  y: number;
  ele: number;
  along: number;
  tx: number;
  ty: number;
};

type PreparedSeg = {
  idx: number;
  seg: Segment;
  pts: SegPt[];
  lengthM: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

function prepareSegment(seg: Segment, idx: number): PreparedSeg {
    const coords = isTravelReversed(seg) ? seg.coords.slice().reverse() : seg.coords;
    const pts: SegPt[] = [];
    let along = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < coords.length; i++) {
      const [lon, lat, ele] = coords[i];
      const p = project(lon, lat);
      let tx = 0;
      let ty = 0;
      if (i > 0) {
        const prev = pts[i - 1];
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        const len = Math.hypot(dx, dy);
        along += len;
        if (len > 1e-6) {
          tx = dx / len;
          ty = dy / len;
        }
        if (i === 1) {
          prev.tx = tx;
          prev.ty = ty;
        }
      }
      pts.push({ x: p.x, y: p.y, ele: Number.isFinite(ele) ? ele : 0, along, tx, ty });
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const prep: PreparedSeg = {
      idx,
      seg,
      pts,
      lengthM: along,
      minX,
      maxX,
      minY,
      maxY,
    };
  return prep;
}

let preparedCache: PreparedSeg[] | null = null;
let preparedByIdCache: Map<string, PreparedSeg> | null = null;

function prepareAll(): PreparedSeg[] {
  if (preparedCache) return preparedCache;
  const out: PreparedSeg[] = [];
  const byId = new Map<string, PreparedSeg>();
  for (const seg of resort.segments) {
    if ((seg.kind !== "piste" && seg.kind !== "lift") || seg.coords.length < 2) continue;
    const prep = prepareSegment(seg, out.length);
    out.push(prep);
    byId.set(seg.id, prep);
  }
  preparedCache = out;
  preparedByIdCache = byId;
  return out;
}

function preparedById(segId: string): PreparedSeg | null {
  prepareAll();
  return preparedByIdCache!.get(segId) ?? null;
}

function projectOnSeg(prep: PreparedSeg, x: number, y: number) {
  const pts = prep.pts;
  let bestDist = Infinity;
  let bestAlong = 0;
  let bestX = pts[0].x;
  let bestY = pts[0].y;
  let bestEle = pts[0].ele;
  let bestTx = pts[0].tx;
  let bestTy = pts[0].ty;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < bestDist) {
      bestDist = d;
      bestAlong = a.along + (b.along - a.along) * t;
      bestX = px;
      bestY = py;
      bestEle = a.ele + (b.ele - a.ele) * t;
      bestTx = b.tx;
      bestTy = b.ty;
    }
  }
  return { dist: bestDist, along: bestAlong, px: bestX, py: bestY, ele: bestEle, tx: bestTx, ty: bestTy };
}

export function pointAtAlong(segId: string, alongM: number): { x: number; y: number; ele: number; fraction: number } | null {
  const prep = preparedById(segId);
  if (!prep || prep.pts.length < 2) return null;
  const clamped = Math.max(0, Math.min(prep.lengthM, alongM));
  const pts = prep.pts;
  let i = 1;
  while (i < pts.length - 1 && pts[i].along < clamped) i++;
  const a = pts[i - 1];
  const b = pts[i];
  const span = b.along - a.along;
  const t = span > 1e-6 ? Math.max(0, Math.min(1, (clamped - a.along) / span)) : 0;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    ele: a.ele + (b.ele - a.ele) * t,
    fraction: prep.lengthM > 0 ? clamped / prep.lengthM : 0,
  };
}

type Cand = {
  /** -1 = off-domain */
  segIdx: number;
  along: number;
  dist: number;
  px: number;
  py: number;
  ele: number;
  emit: number;
};

export type BeamNode = {
  segIdx: number;
  along: number;
  px: number;
  py: number;
  t: number;
  cost: number;
};

const BEAM_SIZE = 8;
const OFF_DOMAIN_EMIT = 14;
const MAX_BRIDGE_GAP_MS = 15 * 60_000;
const BRIDGE_STEP_M = 25;

function candidatesFor(
  preps: PreparedSeg[],
  inp: MatcherInput,
  prevBeam?: readonly BeamNode[],
): Cand[] {
  const acc = Math.max(4, Math.min(50, inp.acc || 10));
  const radius = Math.min(115, Math.max(72, acc * 2.6));
  const sigma = Math.max(7, Math.min(26, acc * 0.85));
  const v = inp.stopped ? 0 : inp.speedMps;
  const vMag = Math.hypot(inp.vx, inp.vy);
  const hasDir = !inp.stopped && v >= 1.4 && vMag > 0.5;

  const list: Cand[] = [];
  for (let i = 0; i < preps.length; i++) {
    const p = preps[i];
    if (
      inp.x < p.minX - radius ||
      inp.x > p.maxX + radius ||
      inp.y < p.minY - radius ||
      inp.y > p.maxY + radius
    ) {
      continue;
    }
    const hit = projectOnSeg(p, inp.x, inp.y);
    if (hit.dist > radius) continue;

    let emit = 0.5 * (hit.dist / sigma) ** 2 + hit.dist * 0.06;
    const isLift = p.seg.kind === "lift";

    if (isLift) {
      if (v > 8.5) emit += 16;
      else if (v > 7.2) emit += 6;
      if (inp.climbMps > 0.25 && v >= 0.8 && v <= 7.2) emit -= 3.5;
      if (inp.climbMps < -0.3 && v >= 2.0) emit += 6.0;
    } else {
      if (inp.climbMps < -0.25 && v >= 2.0) emit -= 2.0;
      if (inp.climbMps > 0.35 && v >= 1.0 && v <= 7.0) emit += 4.5;
    }

    if (hasDir) {
      const cosT = (inp.vx * hit.tx + inp.vy * hit.ty) / vMag;
      if (cosT > 0.35) emit -= 1.5 * cosT;
      else if (cosT < -0.25) emit += 12 * -cosT;
    }

    list.push({
      segIdx: i,
      along: hit.along,
      dist: hit.dist,
      px: hit.px,
      py: hit.py,
      ele: hit.ele,
      emit,
    });
  }

  // Always keep active beam segments as carry-over candidates with Huber-capped
  // emission so a 1–2 fix GPS spike (200+ m) never forces a teleport off-piste.
  if (prevBeam && prevBeam.length > 0) {
    const present = new Set(list.filter((c) => c.dist <= 32).map((c) => c.segIdx));
    let added = 0;
    for (const prev of prevBeam) {
      if (prev.segIdx < 0 || present.has(prev.segIdx) || added >= 2) continue;
      present.add(prev.segIdx);
      const p = preps[prev.segIdx];
      const dtS = Math.max(0, (inp.t - prev.t) / 1000);
      if (dtS > 30) continue;
      const hit = projectOnSeg(p, inp.x, inp.y);
      const maxAdv = Math.max(15, dtS * (p.seg.kind === "lift" ? 7 : 18));
      // While the fix is unreliable, keep advancing at the usual pace so the
      // next good fix is not seen as an impossible forward jump.
      const pace = prev.along + dtS * (p.seg.kind === "lift" ? 3.2 : 6.5);
      const clampedAlong = Math.max(
        prev.along,
        Math.min(p.lengthM, Math.min(prev.along + maxAdv, Math.max(hit.along, pace))),
      );
      const pt = pointAtAlong(p.seg.id, clampedAlong);
      if (!pt) continue;
      list.push({
        segIdx: prev.segIdx,
        along: clampedAlong,
        dist: hit.dist,
        px: pt.x,
        py: pt.y,
        ele: pt.ele,
        emit: 16,
      });
      added++;
    }
  }

  list.sort((a, b) => a.emit - b.emit);
  const kept = list.slice(0, BEAM_SIZE);
  // Always keep off-domain as an escape hatch so village/restaurant walks don't force-snap.
  if (kept.length === 0 || kept[0].dist > 32) {
    kept.push({
      segIdx: -1,
      along: 0,
      dist: 0,
      px: inp.x,
      py: inp.y,
      ele: inp.ele ?? 0,
      emit: OFF_DOMAIN_EMIT,
    });
  }
  return kept;
}

function transCost(
  preps: PreparedSeg[],
  prev: BeamNode,
  cur: Cand,
  dtS: number,
  rawHop: number,
  acc: number,
): number {
  if (prev.segIdx === -1 && cur.segIdx === -1) return 0.5;
  if (prev.segIdx === -1) {
    const pCur = preps[cur.segIdx];
    let c = 3.0;
    if (dtS <= 45 && pCur.seg.kind === "lift" && cur.along > 95 && cur.along / pCur.lengthM > 0.18) {
      c += 20;
    }
    return c;
  }
  if (cur.segIdx === -1) return 4.5;

  const pPrev = preps[prev.segIdx];
  const pCur = preps[cur.segIdx];

  // Long GPS gap: allow plausible movement anywhere on the domain.
  if (dtS > 45) {
    if (rawHop / dtS > 28) return 45;
    if (prev.segIdx === cur.segIdx && cur.along >= prev.along - 25) return 1.0;
    return 4.0;
  }

  // Same segment: enforce monotonicity (downhill on piste, uphill on lift).
  if (prev.segIdx === cur.segIdx) {
    const delta = cur.along - prev.along;
    const backTol = Math.min(22, 8 + acc * 0.5);
    if (delta < -backTol) return 14 + (-delta - backTol) * 0.5;
    if (delta < 0) return -delta * 0.15;
    const maxMove = Math.max(45, dtS * 32 + acc * 2);
    if (delta > maxMove) return 20 + (delta - maxMove) * 0.3;
    // An implausible GPS hop (spike) says nothing about progress: ignore it.
    if (rawHop > Math.max(60, dtS * 30 + acc * 3)) return 0;
    return Math.abs(delta - rawHop) * 0.04;
  }

  // Switching segments.
  const sameFeature = pPrev.seg.kind === pCur.seg.kind && pPrev.seg.name === pCur.seg.name;
  let cost = sameFeature ? 2.0 : 6.5;

  // Lift topology: only exit a lift near its top, only enter a lift near its bottom.
  if (pPrev.seg.kind === "lift") {
    const fromTop = pPrev.lengthM - prev.along;
    if (fromTop > 90 && prev.along / pPrev.lengthM < 0.85) cost += 35;
  }
  if (pCur.seg.kind === "lift") {
    if (cur.along > 90 && cur.along / pCur.lengthM > 0.15) cost += 35;
  }

  // Spatial connectivity between the two matched positions.
  const connDist = Math.hypot(cur.px - prev.px, cur.py - prev.py);
  const maxReach = Math.max(65, dtS * 20 + acc * 1.8);
  if (connDist <= 60) {
    cost += connDist * 0.06;
  } else if (connDist <= Math.min(150, maxReach)) {
    cost += 3.6 + (connDist - 60) * 0.14;
  } else {
    cost += 28 + (connDist - 150) * 0.35;
  }

  return cost;
}

function makeMatchedPoint(
  preps: PreparedSeg[],
  inp: MatcherInput,
  segIdx: number,
  alongM: number,
  distM: number,
  px: number,
  py: number,
  ele: number,
): MatchedPoint {
  if (segIdx < 0) {
    const ll = unproject(inp.x, inp.y);
    return {
      t: inp.t,
      segId: null,
      kind: null,
      name: null,
      alongM: 0,
      fraction: 0,
      x: inp.x,
      y: inp.y,
      lon: ll.lon,
      lat: ll.lat,
      distM: 0,
      ele: inp.ele ?? null,
      stopped: inp.stopped,
    };
  }
  const prep = preps[segIdx];
  const ll = unproject(px, py);
  return {
    t: inp.t,
    segId: prep.seg.id,
    kind: prep.seg.kind === "lift" ? "lift" : "piste",
    name: prep.seg.name,
    alongM,
    fraction: prep.lengthM > 0 ? Math.max(0, Math.min(1, alongM / prep.lengthM)) : 0,
    x: px,
    y: py,
    lon: ll.lon,
    lat: ll.lat,
    distM,
    ele: ele > 0 ? ele : (inp.ele ?? null),
    stopped: inp.stopped,
  };
}

/** Rebuilds intermediate matched points across a GPS gap along the domain graph. */
function bridgeMatchedGap(a: MatchedPoint, b: MatchedPoint): MatchedPoint[] {
  const dtMs = b.t - a.t;
  if (dtMs <= 0 || dtMs > MAX_BRIDGE_GAP_MS) return [];
  const dtS = dtMs / 1000;
  const straight = haversine(a.lon, a.lat, b.lon, b.lat);
  if (straight < 40) return [];

  // Same segment forward: interpolate directly along it.
  if (a.segId && a.segId === b.segId && b.alongM > a.alongM + 35) {
    const len = b.alongM - a.alongM;
    const speed = len / dtS;
    if (speed < 0.7 || speed > 28) return [];
    const n = Math.max(2, Math.min(Math.ceil(len / BRIDGE_STEP_M), Math.floor(dtMs / 1500)));
    const out: MatchedPoint[] = [];
    for (let i = 1; i < n; i++) {
      const along = a.alongM + (len * i) / n;
      const pt = pointAtAlong(a.segId, along);
      if (!pt) continue;
      const ll = unproject(pt.x, pt.y);
      out.push({
        t: Math.round(a.t + (dtMs * i) / n),
        segId: a.segId,
        kind: a.kind,
        name: a.name,
        alongM: along,
        fraction: pt.fraction,
        x: pt.x,
        y: pt.y,
        lon: ll.lon,
        lat: ll.lat,
        distM: 0,
        ele: pt.ele > 0 ? pt.ele : null,
        stopped: false,
        bridged: true,
      });
    }
    return out;
  }

  // Different segments: route through the domain graph.
  const route = routePieces(a.lon, a.lat, b.lon, b.lat, 120);
  if (!route || route.pieces.length === 0) return [];
  const path: { x: number; y: number; segId: string }[] = [];
  for (const piece of route.pieces) {
    const seg = segmentById(piece.segId);
    if (!seg) continue;
    for (const [lon, lat] of piece.coords) {
      const p = project(lon, lat);
      path.push({ x: p.x, y: p.y, segId: piece.segId });
    }
  }
  if (path.length < 2) return [];
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  }
  const len = cum[cum.length - 1];
  const speed = len / dtS;
  if (len < 40 || speed < 0.7 || speed > 28) return [];
  if (len > Math.max(straight * 3.0, straight + 600)) return [];
  if (route.seconds > dtS * 2.5 + 120) return [];

  const n = Math.max(
    2,
    Math.ceil(dtMs / 20_000),
    Math.min(Math.ceil(len / BRIDGE_STEP_M), Math.floor(dtMs / 1500)),
  );
  const out: MatchedPoint[] = [];
  for (let i = 1; i < n; i++) {
    const at = (len * i) / n;
    let k = 1;
    while (k < path.length - 1 && cum[k] < at) k++;
    const p0 = path[k - 1];
    const p1 = path[k];
    const span = cum[k] - cum[k - 1];
    const f = span > 1e-6 ? Math.max(0, Math.min(1, (at - cum[k - 1]) / span)) : 0;
    const x = p0.x + (p1.x - p0.x) * f;
    const y = p0.y + (p1.y - p0.y) * f;
    const seg = segmentById(p1.segId);
    if (!seg || (seg.kind !== "piste" && seg.kind !== "lift")) continue;
    const prep = preparedById(seg.id);
    const hit = prep ? projectOnSeg(prep, x, y) : null;
    const sx = hit ? hit.px : x;
    const sy = hit ? hit.py : y;
    const ll = unproject(sx, sy);
    out.push({
      t: Math.round(a.t + (dtMs * i) / n),
      segId: seg.id,
      kind: seg.kind,
      name: seg.name,
      alongM: hit?.along ?? 0,
      fraction: prep && prep.lengthM > 0 && hit ? hit.along / prep.lengthM : 0,
      x: sx,
      y: sy,
      lon: ll.lon,
      lat: ll.lat,
      distM: 0,
      ele: hit && hit.ele > 0 ? hit.ele : null,
      stopped: false,
      bridged: true,
    });
  }
  return out;
}

/**
 * Runs beam Viterbi over a sequence of cleaned fixes and returns the globally
 * optimal, monotonic, gap-bridged sequence of matched points.
 */
export function matchTrack(
  inputs: readonly MatcherInput[],
  opts?: { initBeam?: BeamNode[] | null; bridgeGaps?: boolean },
): { points: MatchedPoint[]; endBeam: BeamNode[] } {
  if (inputs.length === 0) return { points: [], endBeam: opts?.initBeam ?? [] };
  const preps = prepareAll();
  const n = inputs.length;

  const layers: Cand[][] = new Array(n);
  const back: Int32Array[] = new Array(n);

  let prevBeam: BeamNode[] = opts?.initBeam ? opts.initBeam.slice() : [];

  for (let i = 0; i < n; i++) {
    const inp = inputs[i];
    const cands = candidatesFor(preps, inp, prevBeam);
    layers[i] = cands;
    const bp = new Int32Array(cands.length).fill(-1);
    back[i] = bp;

    const nextBeam: BeamNode[] = new Array(cands.length);
    const acc = Math.max(4, Math.min(50, inp.acc || 10));

    if (prevBeam.length === 0) {
      for (let c = 0; c < cands.length; c++) {
        const cand = cands[c];
        nextBeam[c] = {
          segIdx: cand.segIdx,
          along: cand.along,
          px: cand.px,
          py: cand.py,
          t: inp.t,
          cost: cand.emit,
        };
      }
    } else {
      const dtS = Math.max(0.2, (inp.t - prevBeam[0].t) / 1000);
      const rawHop =
        i > 0 ? Math.hypot(inp.x - inputs[i - 1].x, inp.y - inputs[i - 1].y) : 0;

      // Normalize beam costs each step so float precision never drifts on 30k fixes.
      let minPrev = Infinity;
      for (let p = 0; p < prevBeam.length; p++) {
        if (prevBeam[p].cost < minPrev) minPrev = prevBeam[p].cost;
      }

      for (let c = 0; c < cands.length; c++) {
        const cand = cands[c];
        let bestCost = Infinity;
        let bestPrev = 0;
        for (let p = 0; p < prevBeam.length; p++) {
          const prev = prevBeam[p];
          const tc = transCost(preps, prev, cand, dtS, rawHop, acc);
          const total = prev.cost - minPrev + tc + cand.emit;
          if (total < bestCost) {
            bestCost = total;
            bestPrev = p;
          }
        }
        bp[c] = bestPrev;
        nextBeam[c] = {
          segIdx: cand.segIdx,
          along: cand.along,
          px: cand.px,
          py: cand.py,
          t: inp.t,
          cost: bestCost,
        };
      }
    }

    prevBeam = nextBeam;
  }

  // Backtrack from best final state.
  let bestIdx = 0;
  for (let c = 1; c < prevBeam.length; c++) {
    if (prevBeam[c].cost < prevBeam[bestIdx].cost) bestIdx = c;
  }

  const chosen = new Int32Array(n);
  chosen[n - 1] = bestIdx;
  for (let i = n - 1; i > 0; i--) {
    const p = back[i][chosen[i]];
    chosen[i - 1] = p >= 0 ? p : 0;
  }

  // Build matched points with strict monotonicity clamping on each contiguous segment run.
  const rawMatched: MatchedPoint[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const cand = layers[i][chosen[i]];
    let along = cand.along;
    let px = cand.px;
    let py = cand.py;
    let ele = cand.ele;

    if (i > 0 && cand.segIdx >= 0) {
      const prev = rawMatched[i - 1];
      const seg = preps[cand.segIdx].seg;
      if (prev.segId === seg.id && inputs[i].t - prev.t <= 60_000 && along < prev.alongM) {
        along = prev.alongM;
        const clamped = pointAtAlong(seg.id, along);
        if (clamped) {
          px = clamped.x;
          py = clamped.y;
          ele = clamped.ele;
        }
      }
    }

    const prep = cand.segIdx >= 0 ? preps[cand.segIdx] : null;
    const ll = unproject(px, py);
    rawMatched[i] = {
      t: inputs[i].t,
      segId: prep ? prep.seg.id : null,
      kind: prep && prep.seg.kind !== "link" ? prep.seg.kind : null,
      name: prep ? prep.seg.name : null,
      alongM: prep ? along : 0,
      fraction: prep && prep.lengthM > 0 ? Math.max(0, Math.min(1, along / prep.lengthM)) : 0,
      x: px,
      y: py,
      lon: ll.lon,
      lat: ll.lat,
      distM: cand.dist,
      ele: prep ? ele : (inputs[i].ele ?? null),
      stopped: inputs[i].stopped,
      bridged: false,
    };
  }

  // Despike: a very short excursion (a few fixes, <= 12 s) that leaves a segment
  // and comes straight back to it is a GPS glitch, not a real piste change.
  for (let i = 1; i < n; i++) {
    const a = rawMatched[i - 1];
    if (!a.segId) continue;
    for (let len = 1; len <= 3 && i + len < n; len++) {
      const b = rawMatched[i + len];
      if (!b.segId || b.segId !== a.segId) continue;
      let excursion = false;
      for (let k = i; k < i + len; k++) if (rawMatched[k].segId !== a.segId) excursion = true;
      if (!excursion) break;
      const span = b.t - a.t;
      if (span > 12_000 || b.alongM < a.alongM - 5) break;
      for (let k = i; k < i + len; k++) {
        const f = (rawMatched[k].t - a.t) / Math.max(1, span);
        const along = a.alongM + (b.alongM - a.alongM) * f;
        const pt = pointAtAlong(a.segId, along);
        if (!pt) continue;
        const ll = unproject(pt.x, pt.y);
        rawMatched[k] = {
          ...rawMatched[k],
          segId: a.segId,
          kind: a.kind,
          name: a.name,
          alongM: along,
          fraction: pt.fraction,
          x: pt.x,
          y: pt.y,
          lon: ll.lon,
          lat: ll.lat,
          ele: pt.ele,
          distM: Math.hypot(inputs[k].x - pt.x, inputs[k].y - pt.y),
        };
      }
      break;
    }
  }

  for (let i = 1; i < n; i++) {
    const prev = rawMatched[i - 1];
    const cur = rawMatched[i];
    if (cur.segId && cur.segId === prev.segId && cur.t - prev.t <= 60_000 && cur.alongM < prev.alongM) {
      const pt = pointAtAlong(cur.segId, prev.alongM);
      if (pt) {
        const ll = unproject(pt.x, pt.y);
        rawMatched[i] = { ...cur, alongM: prev.alongM, fraction: pt.fraction, x: pt.x, y: pt.y, lon: ll.lon, lat: ll.lat, ele: pt.ele };
      }
    }
  }

  // Fill gaps along the matched path (same segment or shortest domain route).
  const out: MatchedPoint[] = [];
  const shouldBridge = opts?.bridgeGaps !== false;
  for (let i = 0; i < rawMatched.length; i++) {
    const curPt = rawMatched[i];
    if (shouldBridge && i > 0) {
      const prev = rawMatched[i - 1];
      const dtMs = curPt.t - prev.t;
      if (dtMs > 30_000 && dtMs <= MAX_BRIDGE_GAP_MS) {
        const bridged = bridgeMatchedGap(prev, curPt);
        for (const b of bridged) out.push(b);
      }
    }
    out.push(curPt);
  }

  return { points: out, endBeam: prevBeam };
}

export type OnlineMatcherState = {
  beam: BeamNode[];
  last: MatchedPoint | null;
};

export function emptyOnlineMatcher(): OnlineMatcherState {
  return { beam: [], last: null };
}

/**
 * Single-step online beam update for live foreground GPS fixes.
 */
export function stepOnlineMatcher(
  state: OnlineMatcherState,
  input: MatcherInput,
): { state: OnlineMatcherState; points: MatchedPoint[] } {
  const preps = prepareAll();
  const prevBeam = state.beam;
  const cands = candidatesFor(preps, input, prevBeam);

  let nextBeam: BeamNode[];
  if (prevBeam.length === 0) {
    nextBeam = cands.map((c) => ({
      segIdx: c.segIdx,
      along: c.along,
      px: c.px,
      py: c.py,
      t: input.t,
      cost: c.emit,
    }));
  } else {
    let minPrev = Infinity;
    for (const b of prevBeam) if (b.cost < minPrev) minPrev = b.cost;
    const dtS = Math.max(0.5, (input.t - prevBeam[0].t) / 1000);
    const rawHop = state.last ? Math.hypot(input.x - state.last.x, input.y - state.last.y) : 0;
    const acc = Math.max(4, Math.min(50, input.acc || 10));
    nextBeam = cands.map((cand) => {
      let bestCost = Infinity;
      for (const prev of prevBeam) {
        const tc = transCost(preps, prev, cand, dtS, rawHop, acc);
        const total = prev.cost - minPrev + tc + cand.emit;
        if (total < bestCost) bestCost = total;
      }
      return {
        segIdx: cand.segIdx,
        along: cand.along,
        px: cand.px,
        py: cand.py,
        t: input.t,
        cost: bestCost,
      };
    });
  }

  let bestIdx = 0;
  for (let i = 1; i < nextBeam.length; i++) {
    if (nextBeam[i].cost < nextBeam[bestIdx].cost) bestIdx = i;
  }
  const best = nextBeam[bestIdx];
  const cand = cands[bestIdx];
  let along = best.along;
  let px = best.px;
  let py = best.py;
  let ele = cand.ele;

  if (
    state.last &&
    best.segIdx >= 0 &&
    state.last.segId === preps[best.segIdx].seg.id &&
    input.t - state.last.t <= 60_000 &&
    along < state.last.alongM
  ) {
    along = state.last.alongM;
    const clamped = pointAtAlong(preps[best.segIdx].seg.id, along);
    if (clamped) {
      px = clamped.x;
      py = clamped.y;
      ele = clamped.ele;
    }
  }

  const prep = best.segIdx >= 0 ? preps[best.segIdx] : null;
  const ll = unproject(px, py);
  const pt: MatchedPoint = {
    t: input.t,
    segId: prep ? prep.seg.id : null,
    kind: prep && prep.seg.kind !== "link" ? prep.seg.kind : null,
    name: prep ? prep.seg.name : null,
    alongM: prep ? along : 0,
    fraction: prep && prep.lengthM > 0 ? Math.max(0, Math.min(1, along / prep.lengthM)) : 0,
    x: px,
    y: py,
    lon: ll.lon,
    lat: ll.lat,
    distM: cand.dist,
    ele: prep ? ele : (input.ele ?? null),
    stopped: input.stopped,
    bridged: false,
  };

  const out: MatchedPoint[] = [];
  if (state.last) {
    const dtMs = pt.t - state.last.t;
    if (dtMs > 30_000 && dtMs <= MAX_BRIDGE_GAP_MS) {
      for (const b of bridgeMatchedGap(state.last, pt)) out.push(b);
    }
  }
  out.push(pt);

  return {
    state: { beam: nextBeam, last: pt },
    points: out,
  };
}

export type LiveProjection = {
  seg: Segment;
  dist: number;
  along: number;
  lengthM: number;
  x: number;
  y: number;
  ele: number;
  tx: number;
  ty: number;
  bottom: { x: number; y: number };
  end: { x: number; y: number };
};

let livePrepared: PreparedSeg[] | null = null;
const livePreparedById = new Map<string, PreparedSeg>();

function prepareLive(): PreparedSeg[] {
  if (livePrepared) return livePrepared;
  const base = prepareAll();
  // Links remain valid live labels, but stay out of the day replay matcher.
  const links = resort.segments
    .filter((s) => s.kind === "link" && s.coords.length >= 2)
    .map((s, i) => prepareSegment(s, base.length + i));
  livePrepared = [...base, ...links];
  for (const p of livePrepared) livePreparedById.set(p.seg.id, p);
  return livePrepared;
}

export function projectLiveSegments(x: number, y: number, radius = 120): LiveProjection[] {
  const out: LiveProjection[] = [];
  for (const p of prepareLive()) {
    if (x < p.minX - radius || x > p.maxX + radius || y < p.minY - radius || y > p.maxY + radius)
      continue;
    const h = projectOnSeg(p, x, y);
    if (h.dist <= radius) out.push(liveProjectionFrom(p, h));
  }
  return out;
}

function liveProjectionFrom(
  p: PreparedSeg,
  h: ReturnType<typeof projectOnSeg>,
): LiveProjection {
  return {
    seg: p.seg,
    dist: h.dist,
    along: h.along,
    lengthM: p.lengthM,
    x: h.px,
    y: h.py,
    ele: h.ele,
    tx: h.tx,
    ty: h.ty,
    bottom: p.pts[0],
    end: p.pts[p.pts.length - 1],
  };
}

export function projectLiveSegment(segId: string, x: number, y: number): LiveProjection | null {
  prepareLive();
  const p = livePreparedById.get(segId);
  return p ? liveProjectionFrom(p, projectOnSeg(p, x, y)) : null;
}

/** Whether moving from one matched piste to another follows the domain topology. */
export function liveSegmentsConnected(
  from: LiveProjection,
  to: LiveProjection,
  dtS: number,
  acc: number,
): boolean {
  prepareLive();
  const a = livePreparedById.get(from.seg.id);
  const b = livePreparedById.get(to.seg.id);
  if (!a || !b) return false;
  if (a === b) return true;
  const cost = transCost(
    prepareLive(),
    { segIdx: a.idx, along: from.along, px: from.x, py: from.y, t: 0, cost: 0 },
    { segIdx: b.idx, along: to.along, dist: to.dist, px: to.x, py: to.y, ele: to.ele, emit: 0 },
    Math.min(dtS, 45),
    Math.hypot(to.x - from.x, to.y - from.y),
    acc,
  );
  return cost < 25;
}

/** Piste or link that plausibly starts near the top of a lift. */
export function pisteNearLiftTop(lift: LiveProjection, piste: LiveProjection): boolean {
  return Math.hypot(piste.x - lift.end.x, piste.y - lift.end.y) <= 150;
}
