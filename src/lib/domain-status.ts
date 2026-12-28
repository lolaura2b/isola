import {
  normalizeSearch,
  servedPistesOfLift,
  type DomainFilter,
  isFoodPoi,
} from "./domain-helpers.ts";
import { liftSpecFor } from "./lift-specs.ts";
import type { OpenCount, PisteColor } from "./lumiplan-status.ts";
import { catalog, pois, segmentById, type CatalogItem, type Difficulty } from "./network.ts";
import { haversine } from "./geo.ts";
import { itemLiveStatus, type ResortStatusPayload } from "./resort-status-client.ts";

export const COLOR_DIFFICULTY: Record<PisteColor, Difficulty> = {
  green: "novice",
  blue: "easy",
  red: "intermediate",
  black: "advanced",
};

const COLORS: PisteColor[] = ["green", "blue", "red", "black"];

function validCount(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0;
}

function fallbackCount(items: CatalogItem[], status: ResortStatusPayload | null): OpenCount {
  const segments = status?.segments;
  const matched = new Map<string, boolean>();
  for (const item of items) {
    for (const id of item.segIds) {
      const live = segments?.[id];
      if (!live) continue;
      const key = normalizeSearch(live.officialName || item.name);
      matched.set(key, (matched.get(key) ?? true) && live.status === "open");
    }
  }
  if (matched.size === 0) return { open: 0, total: items.length };
  let open = 0;
  for (const isOpen of matched.values()) if (isOpen) open++;
  return { open, total: matched.size };
}

export function domainOpenCounts(status: ResortStatusPayload | null) {
  let fallback = false;
  const pistes = {} as Record<PisteColor, OpenCount>;
  for (const color of COLORS) {
    const official = status?.summary?.pistesByDifficulty?.[color];
    if (official && validCount(official.open) && validCount(official.total)) {
      pistes[color] = { open: official.open, total: official.total };
    } else {
      fallback = true;
      pistes[color] = fallbackCount(
        catalog.filter((i) => i.kind === "piste" && i.difficulty === COLOR_DIFFICULTY[color]),
        status,
      );
    }
  }
  const liftsOpen = status?.summary?.liftsOpen;
  const liftsTotal = status?.summary?.liftsTotal;
  let lifts: OpenCount;
  if (validCount(liftsOpen) && validCount(liftsTotal)) {
    lifts = { open: liftsOpen, total: liftsTotal };
  } else {
    fallback = true;
    lifts = fallbackCount(
      catalog.filter((i) => i.kind === "lift"),
      status,
    );
  }
  let totalPistes: OpenCount;
  const po = status?.summary?.pistesOpen;
  const pt = status?.summary?.pistesTotal;
  if (validCount(po) && validCount(pt)) {
    totalPistes = { open: po, total: pt };
  } else {
    fallback = true;
    totalPistes = fallbackCount(
      catalog.filter((i) => i.kind === "piste"),
      status,
    );
  }
  const available =
    !!status &&
    (Object.keys(status.segments ?? {}).length > 0 ||
      validCount(liftsOpen) ||
      Object.keys(status.summary?.pistesByDifficulty ?? {}).length > 0);
  return { pistes, totalPistes, lifts, fallback, available };
}

function normalize(value: string): string {
  return normalizeSearch(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

let pisteSectors: Map<string, Set<string>> | null = null;
function localPisteSectors(): Map<string, Set<string>> {
  if (pisteSectors) return pisteSectors;
  pisteSectors = new Map();
  for (const lift of catalog) {
    if (lift.kind !== "lift") continue;
    const sector = liftSpecFor(lift.segIds)?.sector;
    if (!sector) continue;
    for (const served of servedPistesOfLift(lift.segIds)) {
      const set = pisteSectors.get(served.item.id) ?? new Set<string>();
      set.add(sector);
      pisteSectors.set(served.item.id, set);
    }
  }
  return pisteSectors;
}

function liftTypeWords(aerialway: string | null): string {
  switch (aerialway) {
    case "gondola":
      return "télécabine TCD";
    case "chair_lift":
      return "télésiège TSD TSF";
    case "platter":
    case "drag_lift":
    case "t-bar":
      return "téléski TK";
    case "magic_carpet":
      return "tapis";
    default:
      return "";
  }
}

const DIFFICULTY_WORDS: Partial<Record<Difficulty, string>> = {
  novice: "verte vertes",
  easy: "bleue bleues",
  intermediate: "rouge rouges",
  advanced: "noire noires",
  freeride: "freeride",
  park: "snowpark",
};

const sectorCache = new WeakMap<object, Map<string, string>>();
const noStatus = {};
function sectorLookup(status: ResortStatusPayload | null): Map<string, string> {
  const key = status ?? noStatus;
  const cached = sectorCache.get(key);
  if (cached) return cached;
  const map = new Map<string, string>();
  for (const g of groupDomainBySector([...catalog, ...pois], status)) {
    for (const item of g.items) map.set(item.kind + "|" + item.id, g.sector);
  }
  sectorCache.set(key, map);
  return map;
}

export function filterDomainItems(opts: {
  query: string;
  filter: DomainFilter;
  color: PisteColor | null;
  openOnly: boolean;
  status: ResortStatusPayload | null;
}): CatalogItem[] {
  const { filter, color, openOnly, status } = opts;
  const q = normalize(opts.query);
  const parts = q ? q.split(" ") : [];

  const results = [...catalog, ...pois].filter((item) => {
    if (filter === "piste" && item.kind !== "piste") return false;
    if (filter === "lift" && item.kind !== "lift") return false;
    if (filter === "food" && !isFoodPoi(item)) return false;
    if (filter === "poi" && item.kind !== "poi") return false;
    if (color && (item.kind !== "piste" || item.difficulty !== COLOR_DIFFICULTY[color]))
      return false;
    if (
      openOnly &&
      (item.kind === "poi" || itemLiveStatus(item, status?.segments).status !== "open")
    )
      return false;
    if (!q) return true;

    const hay = [item.name];
    for (const id of item.segIds) {
      const live = status?.segments?.[id];
      if (live?.officialName) hay.push(live.officialName);
      if (live?.sector) hay.push(live.sector);
    }
    if (item.kind === "lift") {
      const spec = liftSpecFor(item.segIds);
      hay.push("remontée", "remontees", "RM");
      if (spec) hay.push(spec.shortCode, spec.typeLabel, spec.sector, spec.seatsLabel ?? "");
      else hay.push(liftTypeWords(item.aerialway));
    } else if (item.kind === "piste") {
      hay.push("piste", "pistes");
      if (item.difficulty) hay.push(DIFFICULTY_WORDS[item.difficulty] ?? "");
      const hasOfficialSector = item.segIds.some((id) => status?.segments?.[id]?.sector);
      if (!hasOfficialSector) hay.push(...(localPisteSectors().get(item.id) ?? []));
    } else {
      hay.push(item.poiKind ?? "");
      if (isFoodPoi(item)) hay.push("restaurant", "resto", "manger", "snack", "café", "bar");
      if (item.poiKind === "peak") hay.push("sommet", "cime", "tête");
    }
    hay.push(sectorLookup(status).get(item.kind + "|" + item.id) ?? "");
    const text = normalize(hay.join(" "));
    // Also allow compact lift codes such as "TCD810" for "TCD8/10".
    const compact = normalize(hay.join(" ")).replace(/ /g, "");
    return parts.every(
      (part) =>
        text.includes(part) ||
        (item.kind === "lift" && /[a-z]/.test(part) && /\d/.test(part) && compact.includes(part)),
    );
  });

  if (!q) return results;
  return results.sort((a, b) => {
    const an = normalize(a.name);
    const bn = normalize(b.name);
    const rank = (n: string) => (n === q ? 0 : n.startsWith(q) ? 1 : 2);
    return rank(an) - rank(bn) || an.localeCompare(bn, "fr");
  });
}

export function bulletinTimeLabel(label: string | null | undefined): string | null {
  if (!label?.trim()) return null;
  const m = /(?:à|a)\s*(\d{1,2})[:h](\d{2})/i.exec(label);
  return m ? `${m[1]}h${m[2]}` : label.trim();
}

const OTHER_SECTOR = "Autres lieux";
const SECTOR_ORDER = [
  "Front de Neige",
  "Lombarde",
  "Pélevos",
  "Saint-Sauveur",
  "Combe Grosse",
  "Méné",
];

function canonicalSector(value: string): string {
  const n = normalize(value);
  switch (n) {
    case "lombarde":
      return "Lombarde";
    case "pelevos":
      return "Pélevos";
    case "saint sauveur":
      return "Saint-Sauveur";
    case "station":
    case "front de neige":
      return "Front de Neige";
    case "combe grosse":
      return "Combe Grosse";
    case "mene":
      return "Méné";
    default:
      return value.trim();
  }
}

function directSector(item: CatalogItem, status: ResortStatusPayload | null): string | null {
  if (item.kind === "poi") return null;
  for (const id of item.segIds) {
    const official = status?.segments?.[id]?.sector;
    if (official) return canonicalSector(official);
  }
  if (item.kind === "lift") {
    const local = liftSpecFor(item.segIds)?.sector;
    if (local) return canonicalSector(local);
  }
  return null;
}

export type DomainSectorGroup = {
  sector: string;
  items: CatalogItem[];
  open: number;
  total: number;
};

/** Groups filtered items by official sector; unmatched places use the nearest known lift. */
export function groupDomainBySector(
  items: CatalogItem[],
  status: ResortStatusPayload | null,
): DomainSectorGroup[] {
  const anchors = catalog
    .filter((i) => i.kind === "lift")
    .map((lift) => ({ lift, sector: directSector(lift, status) }))
    .filter((a): a is { lift: CatalogItem; sector: string } => a.sector !== null);

  const nearest = (item: CatalogItem): string => {
    let best = Infinity;
    let sector = OTHER_SECTOR;
    for (const a of anchors) {
      const points: [number, number][] = [[a.lift.lon, a.lift.lat]];
      for (const id of a.lift.segIds) {
        const coords = segmentById(id)?.coords;
        if (coords?.length) {
          const first = coords[0];
          const last = coords[coords.length - 1];
          points.push([first[0], first[1]], [last[0], last[1]]);
        }
      }
      for (const [lon, lat] of points) {
        const dist = haversine(item.lon, item.lat, lon, lat);
        if (dist < best) {
          best = dist;
          sector = a.sector;
        }
      }
    }
    return best <= 1200 ? sector : OTHER_SECTOR;
  };

  const groups = new Map<string, DomainSectorGroup>();
  for (const item of items) {
    const sector = directSector(item, status) ?? nearest(item);
    let g = groups.get(sector);
    if (!g) {
      g = { sector, items: [], open: 0, total: 0 };
      groups.set(sector, g);
    }
    g.items.push(item);
    if (item.kind !== "poi") {
      g.total++;
      if (itemLiveStatus(item, status?.segments).status === "open") g.open++;
    }
  }

  const order = (name: string) => {
    if (name === OTHER_SECTOR) return 1000;
    const i = SECTOR_ORDER.indexOf(name);
    return i >= 0 ? i : 100;
  };
  return [...groups.values()].sort(
    (a, b) => order(a.sector) - order(b.sector) || a.sector.localeCompare(b.sector, "fr"),
  );
}
