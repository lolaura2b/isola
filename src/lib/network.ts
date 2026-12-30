import resortFile from "../data/resort.json" with { type: "json" };
import { project, unproject } from "./geo.ts";
import { LIFT_SPECS } from "./lift-specs.ts";

export type Difficulty = "novice" | "easy" | "intermediate" | "advanced" | "freeride" | "park";
export type Kind = "piste" | "lift" | "link";
export type Dir = "forward" | "reverse" | "both";
export type SkierLevel = "all" | "no_black" | "easy";
export type RouteOptions = {
  level?: SkierLevel;
  maxStartDist?: number;
  maxGoalDist?: number;
  /** Segment ids whose live status is "closed" (official Lumiplan bulletin). */
  closedSegmentIds?: ReadonlySet<string>;
  /** Default true: closed segments are excluded from the route. */
  avoidClosed?: boolean;
  /** Segment ids the skier chose to avoid ("Éviter" on a route step). Always excluded. */
  avoidedSegmentIds?: ReadonlySet<string>;
  /** Segment ids whose live status is unknown: penalized so known-open routes are preferred. */
  unknownSegmentIds?: ReadonlySet<string>;
  /** Segment ids of the explicit destination piste/lift, to block routing when it is closed. */
  destinationSegmentIds?: readonly string[];
  destinationLabel?: string;
  destinationKind?: "piste" | "lift";
};

export const CLOSED_ROUTE_REASON =
  "Aucun itinéraire 100 % ouvert trouvé (remontées/pistes fermées)";

export type Segment = {
  id: string;
  name: string;
  kind: Kind;
  difficulty: Difficulty | null;
  aerialway: string | null;
  dir: Dir;
  lengthM: number;
  base: number;
  top: number;
  coords: [number, number, number][];
};

export type Poi = {
  id: string;
  name: string;
  kind: string;
  lon: number;
  lat: number;
  ele: number;
};

export type DemoPoint = {
  lon: number;
  lat: number;
  ele: number;
  mps: number;
  seg: string;
};

type ResortFile = {
  name: string;
  region: string;
  source: string;
  demoName: string;
  segments: Segment[];
  pois: Poi[];
  demo: DemoPoint[];
};

export const resort = resortFile as unknown as ResortFile;

export type CatalogItem = {
  id: string;
  name: string;
  kind: "piste" | "lift" | "poi";
  difficulty: Difficulty | null;
  aerialway: string | null;
  poiKind: string | null;
  lengthM: number;
  base: number;
  top: number;
  lon: number;
  lat: number;
  segIds: string[];
};

export type RouteStep = {
  segId: string;
  name: string;
  kind: Kind;
  difficulty: Difficulty | null;
  aerialway: string | null;
  lengthM: number;
  verticalM: number;
  seconds: number;
};

export type RouteLeg = {
  steps: RouteStep[];
  distanceM: number;
  seconds: number;
  line: [number, number][];
};

export type RoutePlan =
  | ({ ok: true; alt: RouteLeg | null } & RouteLeg)
  | { ok: false; reason: string; blockedByClosures?: boolean; blockedByAvoided?: boolean };

export const AVOIDED_ROUTE_REASON = "Aucun autre chemin sans ces étapes";

/**
 * All segment ids belonging to the same piste/lift as `segId` (same kind + name),
 * so avoiding one step also avoids the other segments of that piste or lift.
 */
export function relatedSegmentIds(segId: string): string[] {
  const seg = byId.get(segId);
  if (!seg) return [segId];
  if (seg.kind === "link" || !seg.name) return [segId];
  const ids = resort.segments
    .filter((s) => s.kind === seg.kind && s.name === seg.name)
    .map((s) => s.id);
  return ids.includes(segId) ? ids : [segId, ...ids];
}

export type Match = {
  segId: string;
  name: string;
  kind: Kind;
  difficulty: Difficulty | null;
  aerialway: string | null;
  distanceM: number;
  near: boolean;
};

type Pt = { x: number; y: number; lon: number; lat: number; ele: number; along: number };
type Stop = { node: string; along: number };
type Prep = { seg: Segment; pts: Pt[]; stops: Stop[] };
type Edge = {
  to: string;
  segId: string;
  lengthM: number;
  verticalM: number;
  seconds: number;
  coords: [number, number][];
};

const byId = new Map<string, Segment>();
for (const seg of resort.segments) byId.set(seg.id, seg);

export function isSegmentAllowedForLevel(seg: Segment, level: SkierLevel): boolean {
  if (level === "all" || seg.kind !== "piste") return true;
  if (level === "no_black") {
    return seg.difficulty !== "advanced" && seg.difficulty !== "freeride";
  }
  // level === "easy": Vertes & Bleues uniquement
  return seg.difficulty === "novice" || seg.difficulty === "easy";
}

export function effectiveSpeedMps(seg: Segment) {
  return speedMps(seg);
}

function speedMps(seg: Segment) {
  if (seg.kind === "lift") {
    const verified = LIFT_SPECS[seg.id]?.speedMps;
    if (verified != null && verified > 0) return verified;
    if (seg.aerialway === "magic_carpet") return 0.8;
    if (seg.aerialway === "platter" || seg.aerialway === "drag_lift" || seg.aerialway === "t-bar") return 2.2;
    if (seg.aerialway === "chair_lift") return 2.6;
    return 4.2;
  }
  if (seg.kind === "link") return 2.2;
  switch (seg.difficulty) {
    case "novice":
      return 5;
    case "easy":
      return 8;
    case "intermediate":
      return 9.5;
    case "advanced":
      return 11;
    case "freeride":
      return 6;
    case "park":
      return 5;
    default:
      return 7;
  }
}

function edgeSeconds(seg: Segment, lengthM: number) {
  const pen =
    seg.kind === "piste" && (seg.difficulty === "advanced" || seg.difficulty === "freeride")
      ? 1.28
      : seg.kind === "piste" && seg.difficulty === "intermediate"
        ? 1.06
        : 1;
  const wait = seg.kind === "lift" ? 45 : seg.kind === "link" ? 6 : 0;
  return (lengthM / speedMps(seg)) * pen + wait * Math.min(1, lengthM / 80);
}

function buildPts(seg: Segment): Pt[] {
  const pts: Pt[] = [];
  let along = 0;
  for (let i = 0; i < seg.coords.length; i++) {
    const [lon, lat, ele] = seg.coords[i];
    const { x, y } = project(lon, lat);
    if (i > 0) {
      const prev = pts[i - 1];
      along += Math.hypot(x - prev.x, y - prev.y);
    }
    pts.push({ x, y, lon, lat, ele, along });
  }
  return pts;
}

function projectOn(pts: Pt[], lon: number, lat: number) {
  const p = project(lon, lat);
  let best = { dist: Infinity, along: 0, lon, lat, x: p.x, y: p.y };
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    let t = l2 < 0.25 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    const x = a.x + t * dx;
    const y = a.y + t * dy;
    const dist = Math.hypot(p.x - x, p.y - y);
    if (dist < best.dist) {
      const along = a.along + t * (b.along - a.along);
      const ll = unproject(x, y);
      best = { dist, along, lon: ll.lon, lat: ll.lat, x, y };
    }
  }
  return best;
}

function interpolate(pts: Pt[], along: number): [number, number] {
  if (pts.length === 0) return [0, 0];
  if (along <= pts[0].along) return [pts[0].lon, pts[0].lat];
  const last = pts[pts.length - 1];
  if (along >= last.along) return [last.lon, last.lat];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].along >= along) {
      const a = pts[i - 1];
      const b = pts[i];
      const span = b.along - a.along || 1;
      const t = (along - a.along) / span;
      return [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t];
    }
  }
  return [last.lon, last.lat];
}

function interpolateEle(pts: Pt[], along: number): number {
  if (pts.length === 0) return 0;
  if (along <= pts[0].along) return pts[0].ele;
  const last = pts[pts.length - 1];
  if (along >= last.along) return last.ele;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].along >= along) {
      const a = pts[i - 1];
      const b = pts[i];
      const span = b.along - a.along || 1;
      const t = (along - a.along) / span;
      return a.ele + (b.ele - a.ele) * t;
    }
  }
  return last.ele;
}

function edgeVertical(pts: Pt[], fromAlong: number, toAlong: number, lengthM: number): number {
  const raw = Math.abs(interpolateEle(pts, toAlong) - interpolateEle(pts, fromAlong));
  return Math.min(raw, lengthM * 0.95);
}

function sliceLine(pts: Pt[], fromAlong: number, toAlong: number): [number, number][] {
  const reverse = toAlong < fromAlong;
  const lo = Math.min(fromAlong, toAlong);
  const hi = Math.max(fromAlong, toAlong);
  const line: [number, number][] = [interpolate(pts, lo)];
  for (const p of pts) {
    if (p.along > lo + 1 && p.along < hi - 1) line.push([p.lon, p.lat]);
  }
  line.push(interpolate(pts, hi));
  return reverse ? line.reverse() : line;
}

type Junction = { x: number; y: number; endpoint: boolean; si: number; pi: number };

function cellKey(x: number, y: number, size: number) {
  return `${Math.floor(x / size)}:${Math.floor(y / size)}`;
}

function buildGraph() {
  const preps: Prep[] = resort.segments.map((seg) => ({ seg, pts: buildPts(seg), stops: [] }));

  const inserts: { si: number; along: number; x: number; y: number; lon: number; lat: number; ele: number }[][] =
    preps.map(() => []);
  for (let si = 0; si < preps.length; si++) {
    const prep = preps[si];
    if (prep.pts.length < 2) continue;
    for (let sj = 0; sj < preps.length; sj++) {
      if (si === sj) continue;
      for (const end of [preps[sj].pts[0], preps[sj].pts[preps[sj].pts.length - 1]]) {
        const hit = projectOn(prep.pts, end.lon, end.lat);
        if (hit.dist > 26) continue;
        if (hit.along < 12 || hit.along > prep.pts[prep.pts.length - 1].along - 12) continue;
        inserts[si].push({
          si,
          along: hit.along,
          x: hit.x,
          y: hit.y,
          lon: hit.lon,
          lat: hit.lat,
          ele: end.ele,
        });
      }
    }
  }
  for (let si = 0; si < preps.length; si++) {
    if (inserts[si].length === 0) continue;
    const pts = preps[si].pts.slice();
    const sorted = inserts[si].sort((a, b) => a.along - b.along);
    let lastAlong = -100;
    for (const ins of sorted) {
      if (ins.along - lastAlong < 14) continue;
      if (pts.some((p) => Math.abs(p.along - ins.along) < 14)) continue;
      pts.push({ x: ins.x, y: ins.y, lon: ins.lon, lat: ins.lat, ele: ins.ele, along: ins.along });
      lastAlong = ins.along;
    }
    pts.sort((a, b) => a.along - b.along);
    preps[si].pts = pts;
  }

  const junctions: Junction[] = [];
  const mark: number[][] = preps.map((p) => new Array(p.pts.length).fill(0));
  for (let si = 0; si < preps.length; si++) {
    const pts = preps[si].pts;
    if (pts.length === 0) continue;
    mark[si][0] = 1;
    mark[si][pts.length - 1] = 1;
  }

  const buckets = new Map<string, { si: number; pi: number }[]>();
  const SIZE = 30;
  for (let si = 0; si < preps.length; si++) {
    preps[si].pts.forEach((p, pi) => {
      const key = cellKey(p.x, p.y, SIZE);
      const list = buckets.get(key) ?? [];
      list.push({ si, pi });
      buckets.set(key, list);
    });
  }
  for (let si = 0; si < preps.length; si++) {
    preps[si].pts.forEach((p, pi) => {
      const cx = Math.floor(p.x / SIZE);
      const cy = Math.floor(p.y / SIZE);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const list = buckets.get(`${cx + dx}:${cy + dy}`);
          if (!list) continue;
          for (const other of list) {
            if (other.si === si) continue;
            const q = preps[other.si].pts[other.pi];
            if (Math.hypot(p.x - q.x, p.y - q.y) < 18) {
              mark[si][pi] = 1;
              mark[other.si][other.pi] = 1;
            }
          }
        }
      }
    });
  }

  const indexOf = new Map<string, number>();
  for (let si = 0; si < preps.length; si++) {
    preps[si].pts.forEach((p, pi) => {
      if (!mark[si][pi]) return;
      const idx = junctions.length;
      indexOf.set(`${si}:${pi}`, idx);
      const endpoint = pi === 0 || pi === preps[si].pts.length - 1;
      junctions.push({ x: p.x, y: p.y, endpoint, si, pi });
    });
  }

  const parent = junctions.map((_, i) => i);
  const find = (i: number): number => {
    let x = i;
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const jBuckets = new Map<string, number[]>();
  junctions.forEach((j, i) => {
    const key = cellKey(j.x, j.y, 50);
    const list = jBuckets.get(key) ?? [];
    list.push(i);
    jBuckets.set(key, list);
  });
  for (let i = 0; i < junctions.length; i++) {
    const j = junctions[i];
    const cx = Math.floor(j.x / 50);
    const cy = Math.floor(j.y / 50);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = jBuckets.get(`${cx + dx}:${cy + dy}`);
        if (!list) continue;
        for (const k of list) {
          if (k <= i) continue;
          const o = junctions[k];
          const dist = Math.hypot(j.x - o.x, j.y - o.y);
          if (dist < 18 || (j.endpoint && o.endpoint && dist < 45)) union(i, k);
        }
      }
    }
  }

  const nodePos = new Map<string, { x: number; y: number; n: number }>();
  const nodeOf = (si: number, pi: number) => {
    const idx = indexOf.get(`${si}:${pi}`);
    if (idx == null) return null;
    const root = find(idx);
    const id = `n${root}`;
    const acc = nodePos.get(id) ?? { x: 0, y: 0, n: 0 };
    acc.x += junctions[idx].x;
    acc.y += junctions[idx].y;
    acc.n += 1;
    nodePos.set(id, acc);
    return id;
  };

  const adj = new Map<string, Edge[]>();
  const add = (from: string, edge: Edge) => {
    const list = adj.get(from) ?? [];
    list.push(edge);
    adj.set(from, list);
  };

  for (let si = 0; si < preps.length; si++) {
    const prep = preps[si];
    const stops: Stop[] = [];
    prep.pts.forEach((p, pi) => {
      const node = nodeOf(si, pi);
      if (!node) return;
      const prev = stops[stops.length - 1];
      if (prev && prev.node === node) return;
      stops.push({ node, along: p.along });
    });
    prep.stops = stops;
    const seg = prep.seg;
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      const lengthM = b.along - a.along;
      if (lengthM < 8) continue;
      const seconds = edgeSeconds(seg, lengthM);
      const verticalM = edgeVertical(prep.pts, a.along, b.along, lengthM);
      if (seg.dir === "forward" || seg.dir === "both") {
        add(a.node, {
          to: b.node,
          segId: seg.id,
          lengthM,
          verticalM,
          seconds,
          coords: sliceLine(prep.pts, a.along, b.along),
        });
      }
      if (seg.dir === "reverse" || seg.dir === "both") {
        add(b.node, {
          to: a.node,
          segId: seg.id,
          lengthM,
          verticalM,
          seconds,
          coords: sliceLine(prep.pts, b.along, a.along),
        });
      }
    }
  }

  return { preps, adj, nodePos };
}

let graphCache: ReturnType<typeof buildGraph> | null = null;
function graph() {
  graphCache ??= buildGraph();
  return graphCache;
}

export function segmentById(id: string) {
  return byId.get(id) ?? null;
}

function catalogFromSegments(): CatalogItem[] {
  const groups = new Map<string, CatalogItem>();
  for (const seg of resort.segments) {
    if (seg.kind === "link") continue;
    if (!seg.name || seg.name === "Liaison") continue;
    const key = `${seg.kind}|${seg.name}|${seg.difficulty ?? ""}|${seg.aerialway ?? ""}`;
    const mid = seg.coords[Math.floor(seg.coords.length / 2)];
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        id: key,
        name: seg.name,
        kind: seg.kind,
        difficulty: seg.difficulty,
        aerialway: seg.aerialway,
        poiKind: null,
        lengthM: seg.lengthM,
        base: seg.base,
        top: seg.top,
        lon: mid[0],
        lat: mid[1],
        segIds: [seg.id],
      });
    } else {
      existing.lengthM += seg.lengthM;
      existing.base = Math.min(existing.base, seg.base);
      existing.top = Math.max(existing.top, seg.top);
      existing.segIds.push(seg.id);
      if (seg.lengthM > (byId.get(existing.segIds[0])?.lengthM ?? 0)) {
        existing.lon = mid[0];
        existing.lat = mid[1];
      }
    }
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

export const catalog: CatalogItem[] = catalogFromSegments();

export const pois: CatalogItem[] = resort.pois.map((p) => ({
  id: p.id,
  name: p.name,
  kind: "poi",
  difficulty: null,
  aerialway: null,
  poiKind: p.kind,
  lengthM: 0,
  base: p.ele,
  top: p.ele,
  lon: p.lon,
  lat: p.lat,
  segIds: [],
}));

function extremeCoord(segIds: string[], high: boolean): [number, number, number] | null {
  let best: [number, number, number] | null = null;
  for (const id of segIds) {
    const seg = byId.get(id);
    if (!seg) continue;
    for (const c of seg.coords) {
      if (!best || (high ? c[2] > best[2] : c[2] < best[2])) best = c;
    }
  }
  return best;
}

export function arrivalOf(item: CatalogItem): { lon: number; lat: number; label: string } {
  if (item.kind === "poi") return { lon: item.lon, lat: item.lat, label: item.name };
  if (item.kind === "lift") {
    const c = extremeCoord(item.segIds, false);
    return { lon: c?.[0] ?? item.lon, lat: c?.[1] ?? item.lat, label: `Départ ${item.name}` };
  }
  const c = extremeCoord(item.segIds, true);
  return { lon: c?.[0] ?? item.lon, lat: c?.[1] ?? item.lat, label: `Haut de ${item.name}` };
}

export function departureOf(item: CatalogItem): { lon: number; lat: number; label: string } {
  if (item.kind === "poi") return { lon: item.lon, lat: item.lat, label: item.name };
  if (item.kind === "lift") {
    const c = extremeCoord(item.segIds, false);
    return { lon: c?.[0] ?? item.lon, lat: c?.[1] ?? item.lat, label: `Départ ${item.name}` };
  }
  const c = extremeCoord(item.segIds, true);
  return { lon: c?.[0] ?? item.lon, lat: c?.[1] ?? item.lat, label: `Haut de ${item.name}` };
}

type Snap = { prep: Prep; dist: number; along: number; lon: number; lat: number };

function snap(
  lon: number,
  lat: number,
  maxDist: number,
  level: SkierLevel = "all",
  closed: ReadonlySet<string> | null = null,
): Snap | null {
  const { preps } = graph();
  let best: Snap | null = null;
  for (const prep of preps) {
    if (prep.pts.length < 2) continue;
    if (!isSegmentAllowedForLevel(prep.seg, level)) continue;
    if (closed && closed.has(prep.seg.id)) continue;
    const hit = projectOn(prep.pts, lon, lat);
    if (hit.dist > maxDist) continue;
    if (!best || hit.dist < best.dist) {
      best = { prep, dist: hit.dist, along: hit.along, lon: hit.lon, lat: hit.lat };
    }
  }
  return best;
}

function nearestStop(prep: Prep, along: number) {
  let prev: Stop | null = null;
  let next: Stop | null = null;
  for (const stop of prep.stops) {
    if (stop.along <= along) prev = stop;
    if (stop.along >= along && !next) next = stop;
  }
  if (prev && next && prev.node === next.node) return { node: prev.node, virtual: false as const };
  if (prev && Math.abs(prev.along - along) < 18) return { node: prev.node, virtual: false as const };
  if (next && Math.abs(next.along - along) < 18) return { node: next.node, virtual: false as const };
  return { node: null, virtual: true as const, prev, next };
}

type PathEdge = Edge & { from: string };

function dijkstra(
  adj: Map<string, Edge[]>,
  src: string,
  dst: string,
  penalty: (edge: Edge) => number,
  level: SkierLevel = "all",
  closed: ReadonlySet<string> | null = null,
): PathEdge[] | null {
  if (src === dst) return [];
  const dist = new Map<string, number>([[src, 0]]);
  const prev = new Map<string, PathEdge>();
  const used = new Set<string>();
  const nodes = new Set<string>([src, dst, ...adj.keys()]);
  for (const list of adj.values()) for (const e of list) nodes.add(e.to);
  while (used.size < nodes.size) {
    let best: string | null = null;
    let bestD = Infinity;
    for (const n of nodes) {
      if (used.has(n)) continue;
      const d = dist.get(n);
      if (d != null && d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best == null) break;
    if (best === dst) break;
    used.add(best);
    for (const edge of adj.get(best) ?? []) {
      const seg = byId.get(edge.segId);
      if (seg && !isSegmentAllowedForLevel(seg, level)) continue;
      if (closed && closed.has(edge.segId)) continue;
      const nd = bestD + edge.seconds * penalty(edge);
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, { ...edge, from: best });
      }
    }
  }
  if (!prev.has(dst)) return null;
  const edges: PathEdge[] = [];
  let cursor = dst;
  while (cursor !== src) {
    const edge = prev.get(cursor);
    if (!edge) return null;
    edges.push(edge);
    cursor = edge.from;
  }
  edges.reverse();
  return edges;
}

function collapse(edges: PathEdge[]) {
  const steps: RouteStep[] = [];
  const line: [number, number][] = [];
  for (const edge of edges) {
    const seg = byId.get(edge.segId);
    if (!seg) continue;
    if (line.length === 0) line.push(...edge.coords);
    else line.push(...edge.coords.slice(1));
    const last = steps[steps.length - 1];
    const tinyLink = seg.kind === "link" && edge.lengthM < 80;
    const sameRun = last && last.name === seg.name && last.kind === seg.kind && seg.kind !== "link";
    if (last && (last.segId === edge.segId || sameRun || (tinyLink && last.kind !== "link"))) {
      last.lengthM += edge.lengthM;
      last.verticalM += edge.verticalM;
      last.seconds += edge.seconds;
      continue;
    }
    if (tinyLink && steps.length === 0) continue;
    steps.push({
      segId: seg.id,
      name: seg.name,
      kind: seg.kind,
      difficulty: seg.difficulty,
      aerialway: seg.aerialway,
      lengthM: edge.lengthM,
      verticalM: edge.verticalM,
      seconds: edge.seconds,
    });
  }
  const distanceM = steps.reduce((sum, s) => sum + s.lengthM, 0);
  const seconds = steps.reduce((sum, s) => sum + s.seconds, 0);
  return { steps, distanceM, seconds, line };
}

function signature(steps: RouteStep[]) {
  return steps
    .filter((s) => s.kind !== "link")
    .map((s) => s.name)
    .join(">");
}

export type RoutePiece = { segId: string; lengthM: number; coords: [number, number][] };

/** Raw pieces of the best route between two points, or null when none exists. */
export function routePieces(
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number,
  maxSnapM: number,
): { pieces: RoutePiece[]; seconds: number } | null {
  let found: PathEdge[] | null = null;
  const plan = planRouteCore(
    fromLon,
    fromLat,
    toLon,
    toLat,
    { maxStartDist: maxSnapM, maxGoalDist: maxSnapM },
    null,
    (edges) => {
      found = edges;
    },
  );
  const edges = found as PathEdge[] | null;
  if (!plan.ok || !edges) return null;
  return {
    pieces: edges.map((e) => ({ segId: e.segId, lengthM: e.lengthM, coords: e.coords })),
    seconds: plan.seconds,
  };
}

/**
 * Prefer a coherent route through known-open pistes and lifts when the detour is reasonable.
 * Otherwise keep the normal route (shown with warnings), including at night when little is known.
 */
export function planRoute(
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number,
  options?: RouteOptions,
): RoutePlan {
  const unknown = options?.unknownSegmentIds;
  if (!unknown || unknown.size === 0) return planRouteBase(fromLon, fromLat, toLon, toLat, options);
  const baseOptions: RouteOptions = { ...options, unknownSegmentIds: undefined };
  const base = planRouteBase(fromLon, fromLat, toLon, toLat, baseOptions);
  if (!base.ok) return base;
  const isUnknown = (id: string) => {
    const seg = byId.get(id);
    return unknown.has(id) && !!seg && seg.kind !== "link";
  };
  if (!base.steps.some((step) => isUnknown(step.segId))) return base;
  if (options?.destinationSegmentIds?.some((id) => isUnknown(id))) return base;

  const excluded = new Set<string>(options?.avoidedSegmentIds ?? []);
  for (const id of unknown) if (isUnknown(id)) excluded.add(id);
  const known = planRouteBase(fromLon, fromLat, toLon, toLat, {
    ...baseOptions,
    avoidedSegmentIds: excluded,
  });
  if (!known.ok || known.line.length === 0 || base.line.length === 0) return base;

  // Do not replace the route with one that starts or ends noticeably farther from the requested points.
  const dist = (p: [number, number], lon: number, lat: number) => {
    const a = project(p[0], p[1]);
    const b = project(lon, lat);
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const startOk =
    dist(known.line[0], fromLon, fromLat) <= dist(base.line[0], fromLon, fromLat) + 60;
  const endOk =
    dist(known.line[known.line.length - 1], toLon, toLat) <=
    dist(base.line[base.line.length - 1], toLon, toLat) + 60;
  const reasonable = known.seconds <= base.seconds * 1.5 && known.seconds - base.seconds <= 600;
  if (!startOk || !endOk || !reasonable) return base;
  // Keep the original route available as an alternative, with its status warnings.
  return {
    ...known,
    alt: {
      steps: base.steps,
      distanceM: base.distanceM,
      seconds: base.seconds,
      line: base.line,
    },
  };
}

function planRouteBase(
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number,
  options?: RouteOptions,
): RoutePlan {
  const closedIds = options?.closedSegmentIds;
  const avoidClosed = (options?.avoidClosed ?? true) && !!closedIds && closedIds.size > 0;
  const closedOnly: ReadonlySet<string> | null = avoidClosed ? closedIds! : null;

  if (
    avoidClosed &&
    options?.destinationSegmentIds &&
    options.destinationSegmentIds.length > 0 &&
    options.destinationSegmentIds.some((id) => closedIds!.has(id))
  ) {
    const noun = options.destinationKind === "lift" ? "La remontée" : "La piste";
    const name = options.destinationLabel?.trim();
    const reason = name ? `${noun} ${name} est fermée.` : `${noun} demandée est fermée.`;
    return { ok: false, reason, blockedByClosures: true };
  }
  const avoided = options?.avoidedSegmentIds;
  const hasAvoided = !!avoided && avoided.size > 0;

  if (!hasAvoided) {
    if (!avoidClosed) return planRouteCore(fromLon, fromLat, toLon, toLat, options, null);
    const plan = planRouteCore(fromLon, fromLat, toLon, toLat, options, closedOnly);
    if (plan.ok) return plan;
    // Only blame closures when a route exists once closed segments are allowed again.
    const relaxed = planRouteCore(fromLon, fromLat, toLon, toLat, options, null);
    if (relaxed.ok) return { ok: false, reason: CLOSED_ROUTE_REASON, blockedByClosures: true };
    return plan;
  }

  const blocked = new Set<string>(avoided);
  if (closedOnly) for (const id of closedOnly) blocked.add(id);
  const plan = planRouteCore(fromLon, fromLat, toLon, toLat, options, blocked);
  if (plan.ok) return plan;
  // Blame the skier's exclusions only when a route exists without them (closures still respected).
  const withoutAvoided = planRouteCore(fromLon, fromLat, toLon, toLat, options, closedOnly);
  if (withoutAvoided.ok) {
    return { ok: false, reason: AVOIDED_ROUTE_REASON, blockedByAvoided: true };
  }
  if (closedOnly) {
    const relaxed = planRouteCore(fromLon, fromLat, toLon, toLat, options, null);
    if (relaxed.ok) return { ok: false, reason: CLOSED_ROUTE_REASON, blockedByClosures: true };
  }
  return withoutAvoided;
}

function planRouteCore(
  fromLon: number,
  fromLat: number,
  toLon: number,
  toLat: number,
  options: RouteOptions | undefined,
  closed: ReadonlySet<string> | null,
  onEdges?: (edges: PathEdge[]) => void,
): RoutePlan {
  const level: SkierLevel = options?.level ?? "all";
  const maxStartDist = options?.maxStartDist ?? 460;
  const maxGoalDist = options?.maxGoalDist ?? 460;
  const start = snap(fromLon, fromLat, maxStartDist, level, closed);
  const goal = snap(toLon, toLat, maxGoalDist, level, closed);
  if (!start) {
    if (level !== "all" && snap(fromLon, fromLat, maxStartDist, "all")) {
      return {
        ok: false,
        reason:
          level === "easy"
            ? "Aucune piste verte ou bleue près du départ. Essaie « Sans noires » ou « Tous niveaux »."
            : "Aucune piste autorisée près du départ pour ce niveau.",
      };
    }
    return { ok: false, reason: "Rapproche-toi des pistes pour calculer un itinéraire." };
  }
  if (!goal) {
    if (level !== "all" && snap(toLon, toLat, maxGoalDist, "all")) {
      return {
        ok: false,
        reason:
          level === "easy"
            ? "Cette destination n'est pas accessible en vertes et bleues uniquement."
            : "Cette destination n'est pas accessible sans piste noire.",
      };
    }
    return { ok: false, reason: "Ce point n'est pas relié au domaine balisé." };
  }

  const { adj } = graph();
  const added: string[] = [];
  const push = (from: string, edge: Edge) => {
    const list = adj.get(from) ?? [];
    list.push(edge);
    adj.set(from, list);
    added.push(from);
  };
  const rollback = () => {
    for (let i = added.length - 1; i >= 0; i--) {
      const list = adj.get(added[i]);
      list?.pop();
      if (list && list.length === 0) adj.delete(added[i]);
    }
  };

  const attach = (hit: Snap, id: string, incoming: boolean) => {
    const near = nearestStop(hit.prep, hit.along);
    if (!near.virtual && near.node) return near.node;
    const seg = hit.prep.seg;
    const allowForward = seg.dir !== "reverse";
    const allowBack = seg.dir !== "forward";
    const prev = near.prev ?? null;
    const next = near.next ?? null;
    if (incoming) {
      if (prev && allowForward) {
        const lengthM = Math.max(8, hit.along - prev.along);
        push(prev.node, {
          to: id,
          segId: seg.id,
          lengthM,
          verticalM: edgeVertical(hit.prep.pts, prev.along, hit.along, lengthM),
          seconds: edgeSeconds(seg, lengthM),
          coords: sliceLine(hit.prep.pts, prev.along, hit.along),
        });
      }
      if (next && allowBack) {
        const lengthM = Math.max(8, next.along - hit.along);
        push(next.node, {
          to: id,
          segId: seg.id,
          lengthM,
          verticalM: edgeVertical(hit.prep.pts, next.along, hit.along, lengthM),
          seconds: edgeSeconds(seg, lengthM),
          coords: sliceLine(hit.prep.pts, next.along, hit.along),
        });
      }
    } else {
      if (next && allowForward) {
        const lengthM = Math.max(8, next.along - hit.along);
        push(id, {
          to: next.node,
          segId: seg.id,
          lengthM,
          verticalM: edgeVertical(hit.prep.pts, hit.along, next.along, lengthM),
          seconds: edgeSeconds(seg, lengthM),
          coords: sliceLine(hit.prep.pts, hit.along, next.along),
        });
      }
      if (prev && allowBack) {
        const lengthM = Math.max(8, hit.along - prev.along);
        push(id, {
          to: prev.node,
          segId: seg.id,
          lengthM,
          verticalM: edgeVertical(hit.prep.pts, hit.along, prev.along, lengthM),
          seconds: edgeSeconds(seg, lengthM),
          coords: sliceLine(hit.prep.pts, hit.along, prev.along),
        });
      }
    }
    return id;
  };

  try {
    const src = attach(start, "v-src", false);
    const dst = attach(goal, "v-dst", true);
    if (start.prep === goal.prep) {
      const seg = start.prep.seg;
      const forward = goal.along >= start.along && seg.dir !== "reverse";
      const back = goal.along <= start.along && seg.dir !== "forward";
      if (forward || back) {
        const lengthM = Math.abs(goal.along - start.along);
        if (lengthM < 30 && src === dst) {
          return { ok: true, steps: [], distanceM: 0, seconds: 0, line: [], alt: null };
        }
        const clampedLen = Math.max(lengthM, 1);
        push(src, {
          to: dst,
          segId: seg.id,
          lengthM: clampedLen,
          verticalM: edgeVertical(start.prep.pts, start.along, goal.along, clampedLen),
          seconds: edgeSeconds(seg, clampedLen),
          coords: sliceLine(start.prep.pts, start.along, goal.along),
        });
      }
    }
    if (src === dst) {
      return { ok: true, steps: [], distanceM: 0, seconds: 0, line: [], alt: null };
    }
    const primaryEdges = dijkstra(adj, src, dst, () => 1, level, closed);
    if (!primaryEdges) {
      const reason =
        level === "easy"
          ? "Aucun itinéraire en vertes & bleues vers cette destination. Essaie « Sans noires » ou « Tous niveaux »."
          : level === "no_black"
            ? "Aucun itinéraire sans piste noire vers cette destination. Essaie « Tous niveaux »."
            : "Pas de descente balisée jusqu'à ce point. Il faut peut-être changer de versant.";
      return { ok: false, reason };
    }
    const primary = collapse(primaryEdges);
    if (onEdges) {
      onEdges(primaryEdges);
      return { ok: true, ...primary, alt: null };
    }
    if (primary.distanceM < 35) {
      return { ok: true, steps: [], distanceM: 0, seconds: 0, line: [], alt: null };
    }
    const usedLifts = new Set(
      primaryEdges.filter((e) => byId.get(e.segId)?.kind === "lift").map((e) => e.segId),
    );
    let alt: RouteLeg | null = null;
    if (usedLifts.size > 0) {
      const altEdges = dijkstra(adj, src, dst, (e) => (usedLifts.has(e.segId) ? 6 : 1), level, closed);
      if (altEdges) {
        const folded = collapse(altEdges);
        if (signature(folded.steps) !== signature(primary.steps) && folded.steps.length > 0) {
          alt = folded;
        }
      }
    }
    return { ok: true, ...primary, alt };
  } finally {
    rollback();
  }
}

export function matchHere(
  lon: number,
  lat: number,
  hint?: { speedMps?: number; climbMps?: number; prevSegId?: string | null },
): Match | null {
  const { preps } = graph();
  const speed = hint?.speedMps ?? 0;
  const climb = hint?.climbMps ?? 0;
  let best: { prep: Prep; dist: number; score: number } | null = null;
  for (const prep of preps) {
    if (prep.pts.length < 2) continue;
    const hit = projectOn(prep.pts, lon, lat);
    if (hit.dist > 80) continue;
    let score = hit.dist;
    if (hint?.prevSegId === prep.seg.id) score -= 14;
    if (prep.seg.kind === "link") score += 12;
    if (speed > 8 && prep.seg.kind === "lift") score += 30;
    if (climb > 0.7 && speed < 7 && prep.seg.kind === "lift") score -= 18;
    if (climb < -0.5 && prep.seg.kind === "piste") score -= 8;
    if (!best || score < best.score) best = { prep, dist: hit.dist, score };
  }
  if (!best) return null;
  const sticky = hint?.prevSegId === best.prep.seg.id && best.dist < 72;
  if (best.dist > 58 && !sticky) return null;
  const seg = best.prep.seg;
  return {
    segId: seg.id,
    name: seg.name,
    kind: seg.kind,
    difficulty: seg.difficulty,
    aerialway: seg.aerialway,
    distanceM: best.dist,
    near: best.dist > 32,
  };
}
