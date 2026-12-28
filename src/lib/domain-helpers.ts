import { haversine } from "./geo.ts";
import { LIFT_SPECS, liftSpecFor, type LiftSpec } from "./lift-specs.ts";
import { catalog, pois, resort, segmentById, type CatalogItem, type Difficulty, type Segment } from "./network.ts";

export type GeoBounds = {
  minLon: number;
  maxLon: number;
  minLat: number;
  maxLat: number;
};

export type ServedPiste = {
  item: CatalogItem;
  distanceM: number;
};

export type DomainFilter = "all" | "piste" | "lift" | "food" | "poi";

export function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function boundsOfSegments(segIds: string[]): GeoBounds | null {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const id of segIds) {
    const seg = segmentById(id);
    if (!seg) continue;
    for (const [lon, lat] of seg.coords) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  if (!Number.isFinite(minLon)) return null;
  return { minLon, maxLon, minLat, maxLat };
}


/**
 * Returns ALL segment IDs belonging to a piste or lift across resort.json
 * (matching both item.segIds and any additional segments sharing the same kind & normalized name),
 * so multi-segment pistes and lifts are highlighted and framed in full from top to bottom.
 */
export function allSegmentIdsForItem(item: CatalogItem): string[] {
  if (item.kind === "poi") return [];
  const ids = new Set<string>(item.segIds);
  const targetName = normalizeSearch(item.name);
  if (targetName) {
    for (const seg of resort.segments) {
      if (seg.kind !== item.kind) continue;
      if (normalizeSearch(seg.name) === targetName) {
        ids.add(seg.id);
      }
    }
  }
  return [...ids];
}

export function allSegmentsOfItem(item: CatalogItem): Segment[] {
  const ids = allSegmentIdsForItem(item);
  const out: Segment[] = [];
  for (const id of ids) {
    const seg = segmentById(id);
    if (seg) out.push(seg);
  }
  return out;
}

export function endpointsOfSegments(
  segIds: string[],
): { top: [number, number]; bottom: [number, number] } | null {
  let highest: [number, number, number] | null = null;
  let lowest: [number, number, number] | null = null;
  for (const id of segIds) {
    const seg = segmentById(id);
    if (!seg || seg.coords.length === 0) continue;
    for (const c of seg.coords) {
      if (!highest || c[2] > highest[2]) highest = c;
      if (!lowest || c[2] < lowest[2]) lowest = c;
    }
  }
  if (!highest || !lowest) return null;
  return { top: [highest[0], highest[1]], bottom: [lowest[0], lowest[1]] };
}

export function boundsOfLine(line: [number, number][]): GeoBounds | null {
  if (line.length === 0) return null;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of line) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  if (!Number.isFinite(minLon)) return null;
  return { minLon, maxLon, minLat, maxLat };
}

export function boundsOfCatalogItem(item: CatalogItem): GeoBounds {
  const allIds = allSegmentIdsForItem(item);
  if (allIds.length > 0) {
    const b = boundsOfSegments(allIds);
    if (b) return b;
  }
  // Small bounding box around a single POI point (~180m span)
  const dLon = 0.0014;
  const dLat = 0.001;
  return {
    minLon: item.lon - dLon,
    maxLon: item.lon + dLon,
    minLat: item.lat - dLat,
    maxLat: item.lat + dLat,
  };
}

const pisteCatalogByName = new Map<string, CatalogItem>();
for (const item of catalog) {
  if (item.kind === "piste") {
    pisteCatalogByName.set(`${item.name}|${item.difficulty ?? ""}`, item);
  }
}

const servedCache = new Map<string, ServedPiste[]>();

/**
 * Computes pistes directly served by a lift by finding pistes in resort.json
 * whose upper section passes within 220m of the lift's top station.
 */
export function servedPistesOfLift(liftSegIds: string[]): ServedPiste[] {
  const key = liftSegIds.join(",");
  const cached = servedCache.get(key);
  if (cached) return cached;

  const topPoints: [number, number][] = [];
  for (const id of liftSegIds) {
    const seg = segmentById(id);
    if (seg && seg.coords.length > 0) {
      const top = seg.coords[seg.coords.length - 1];
      topPoints.push([top[0], top[1]]);
    }
  }
  if (topPoints.length === 0) return [];

  const bestByItem = new Map<string, ServedPiste>();
  const pistes = resort.segments.filter((s) => s.kind === "piste" && s.name && s.name !== "Liaison");

  for (const piste of pistes) {
    const checkCount = Math.max(2, Math.ceil(piste.coords.length * 0.4));
    let minDist = Infinity;
    for (const [tlon, tlat] of topPoints) {
      for (let i = 0; i < checkCount; i++) {
        const [plon, plat] = piste.coords[i];
        const d = haversine(tlon, tlat, plon, plat);
        if (d < minDist) minDist = d;
      }
    }
    if (minDist <= 220) {
      const catItem = pisteCatalogByName.get(`${piste.name}|${piste.difficulty ?? ""}`);
      if (!catItem) continue;
      const existing = bestByItem.get(catItem.id);
      if (!existing || minDist < existing.distanceM) {
        bestByItem.set(catItem.id, { item: catItem, distanceM: Math.round(minDist) });
      }
    }
  }

  const diffOrder: Record<Difficulty, number> = {
    novice: 0,
    easy: 1,
    intermediate: 2,
    advanced: 3,
    freeride: 4,
    park: 5,
  };

  const result = [...bestByItem.values()].sort((a, b) => {
    if (Math.abs(a.distanceM - b.distanceM) > 45) return a.distanceM - b.distanceM;
    const da = a.item.difficulty ? diffOrder[a.item.difficulty] : 9;
    const db = b.item.difficulty ? diffOrder[b.item.difficulty] : 9;
    return da - db || a.item.name.localeCompare(b.item.name, "fr");
  });

  servedCache.set(key, result);
  return result;
}

export function isFoodPoi(item: CatalogItem): boolean {
  return (
    item.kind === "poi" &&
    (item.poiKind === "restaurant" ||
    item.poiKind === "cafe" ||
    item.poiKind === "food" ||
    item.poiKind === "bar")
  );
}

export function searchCatalogItems(query: string, filter: DomainFilter = "all"): CatalogItem[] {
  const q = normalizeSearch(query);
  const filtered = [...catalog, ...pois].filter((item) => {
    if (filter === "piste" && item.kind !== "piste") return false;
    if (filter === "lift" && item.kind !== "lift") return false;
    if (filter === "food" && !isFoodPoi(item)) return false;
    if (filter === "poi" && item.kind !== "poi") return false;
    if (!q) return true;

    const hay: string[] = [item.name];
    if (item.kind === "lift") {
      const spec: LiftSpec | null = liftSpecFor(item.segIds);
      if (spec) {
        hay.push(spec.shortCode, spec.typeLabel, spec.sector, spec.seatsLabel ?? "");
      }
      hay.push("remontee", "telesiege", "telecabine", "teleski", "tapis");
    } else if (item.kind === "piste") {
      hay.push("piste", item.difficulty ?? "");
      if (item.difficulty === "novice") hay.push("verte");
      if (item.difficulty === "easy") hay.push("bleue");
      if (item.difficulty === "intermediate") hay.push("rouge");
      if (item.difficulty === "advanced") hay.push("noire");
    } else if (item.kind === "poi") {
      hay.push(item.poiKind ?? "");
      if (isFoodPoi(item)) hay.push("restaurant", "resto", "manger", "snack", "cafe", "bar");
      if (item.poiKind === "peak") hay.push("sommet", "cime", "tete");
    }
    const text = normalizeSearch(hay.join(" "));
    return q.split(/\s+/).every((part) => text.includes(part));
  });

  if (!q) return filtered;

  return filtered.sort((a, b) => {
    const an = normalizeSearch(a.name);
    const bn = normalizeSearch(b.name);
    const aExact = an === q ? 0 : an.startsWith(q) ? 1 : 2;
    const bExact = bn === q ? 0 : bn.startsWith(q) ? 1 : 2;
    if (aExact !== bExact) return aExact - bExact;
    return an.localeCompare(bn, "fr");
  });
}

export function getLiftSummaryBadge(segIds: string[]): string | null {
  for (const id of segIds) {
    if (LIFT_SPECS[id]) return LIFT_SPECS[id].shortCode;
  }
  return null;
}
