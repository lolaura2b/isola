import { haversine, project } from "./geo.ts";
import {
  catalog,
  pois,
  segmentById,
  resort,
  type CatalogItem,
  type Difficulty,
  type Segment,
} from "./network.ts";
import { liftLabel } from "./ski.ts";

/**
 * Where a friend currently is on the Isola 2000 domain, derived from the GPS fix
 * they share in a live session (lat/lon, optional speed).
 *
 * Note: the session backend does not store the friend's GPS altitude, so the
 * altitude returned here comes from the domain data (elevation of the matched
 * piste/lift point or POI) and is flagged with `eleSource`.
 */

export type SkierFix = {
  lat: number | null | undefined;
  lon: number | null | undefined;
  /** GPS altitude in metres, only if the fix carries one (not stored by sessions today). */
  ele?: number | null;
  /** Speed in m/s, as stored by the session backend. */
  speed?: number | null;
  /** Locally tracked live segment. Omitted for a standalone, stateless lookup. */
  liveSegment?: { segId: string | null };
};

export type SkierLocationKind = "poi" | "lift" | "piste" | "off-piste";

export type SkierLocation = {
  kind: SkierLocationKind;
  /** Full natural French sentence, e.g. "Sur la piste bleue Genisserie". */
  label: string;
  /** Short badge text, e.g. "Piste bleue · Genisserie". */
  shortLabel: string;
  /** Category word for the badge, e.g. "Piste bleue", "Télésiège", "Resto". */
  category: string;
  name: string | null;
  difficulty: Difficulty | null;
  liftType: string | null;
  poiKind: string | null;
  /** Distance in metres from the fix to the matched feature (nearest feature when off-piste). */
  distanceM: number | null;
  /** Altitude in metres (GPS altitude if provided, otherwise domain elevation). */
  ele: number | null;
  eleSource: "gps" | "domain" | null;
  /** Catalog item of the matched feature, so the UI can open it on the map. */
  target: CatalogItem | null;
};

export const POI_RADIUS_M = 40;
export const POI_RADIUS_MOVING_M = 22;
export const LIFT_RADIUS_M = 45;
export const PISTE_RADIUS_M = 65;
export const DOMAIN_RADIUS_M = 500;
/** Below this speed (m/s, ~5.4 km/h) the skier is considered slow / stationary. */
const SLOW_MPS = 1.5;

const PLACE_KINDS = new Set(["restaurant", "cafe", "food", "bar", "station"]);

type XY = { x: number; y: number };

function distPointToSegment(
  p: XY,
  a: XY & { ele: number },
  b: XY & { ele: number },
): { dist: number; ele: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const qx = a.x + t * dx;
  const qy = a.y + t * dy;
  return { dist: Math.hypot(p.x - qx, p.y - qy), ele: a.ele + t * (b.ele - a.ele) };
}

type SegHit = { seg: Segment; dist: number; ele: number };

function segmentHit(p: XY, seg: Segment): SegHit | null {
  let best: SegHit | null = null;
  for (let i = 1; i < seg.coords.length; i++) {
    const a0 = seg.coords[i - 1];
    const b0 = seg.coords[i];
    const hit = distPointToSegment(
      p,
      { ...project(a0[0], a0[1]), ele: a0[2] },
      { ...project(b0[0], b0[1]), ele: b0[2] },
    );
    if (!best || hit.dist < best.dist) best = { seg, dist: hit.dist, ele: hit.ele };
  }
  return best;
}

function nearestSegment(p: XY, kind: "piste" | "lift"): SegHit | null {
  let best: SegHit | null = null;
  for (const seg of resort.segments) {
    // "link" segments are unnamed liaisons between pistes: treat them as pistes.
    const isPiste = seg.kind === "piste" || seg.kind === "link";
    if (kind === "piste" ? !isPiste : seg.kind !== "lift") continue;
    const coords = seg.coords;
    if (coords.length === 0) continue;
    if (coords.length === 1) {
      const c = project(coords[0][0], coords[0][1]);
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (!best || d < best.dist) best = { seg, dist: d, ele: coords[0][2] };
      continue;
    }
    for (let i = 1; i < coords.length; i++) {
      const a0 = coords[i - 1];
      const b0 = coords[i];
      const a = { ...project(a0[0], a0[1]), ele: a0[2] };
      const b = { ...project(b0[0], b0[1]), ele: b0[2] };
      const hit = distPointToSegment(p, a, b);
      if (!best || hit.dist < best.dist) best = { seg, dist: hit.dist, ele: hit.ele };
    }
  }
  return best;
}

function catalogItemForSegment(seg: Segment): CatalogItem | null {
  return catalog.find((item) => item.kind !== "poi" && item.segIds.includes(seg.id)) ?? null;
}

function catalogItemForPoi(id: string): CatalogItem | null {
  return pois.find((item) => item.id === id) ?? null;
}

function difficultyWord(d: Difficulty | null): string {
  switch (d) {
    case "novice":
      return "verte";
    case "easy":
      return "bleue";
    case "intermediate":
      return "rouge";
    case "advanced":
      return "noire";
    default:
      return "";
  }
}

function poiCategory(kind: string): string {
  switch (kind) {
    case "bar":
      return "Bar";
    case "food":
      return "Snack";
    case "cafe":
      return "Café";
    case "station":
      return "Station";
    default:
      return "Resto";
  }
}

function poiSentence(name: string, kind: string): string {
  if (kind === "station") return `À la ${name.replace(/^Station /, "station ")}`;
  const place =
    kind === "bar" ? "bar" : kind === "food" ? "snack" : kind === "cafe" ? "café" : "restaurant";
  // Keep the place name intact ("Au restaurant Le Schuss", "Au bar Le Txupito").
  if (/^(le|la|les|l')\s?/i.test(name)) {
    return `Au ${place} ${name}`;
  }
  return `Au ${name}`;
}

function liftArticle(type: string): string {
  return type === "Télécabine" || type === "Remontée" ? "la" : "le";
}

function pickEle(
  fixEle: number | null | undefined,
  domainEle: number | null,
): { ele: number | null; eleSource: SkierLocation["eleSource"] } {
  if (fixEle != null && Number.isFinite(fixEle))
    return { ele: Math.round(fixEle), eleSource: "gps" };
  if (domainEle != null) return { ele: Math.round(domainEle), eleSource: "domain" };
  return { ele: null, eleSource: null };
}

export function locateSkierOnDomain(fix: SkierFix): SkierLocation | null {
  const { lat, lon } = fix;
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const p = project(lon, lat);
  const speed = fix.speed != null && Number.isFinite(fix.speed) ? fix.speed : null;
  const slow = speed == null || speed < SLOW_MPS;

  // Nearest place POI (restaurants, snacks, bars, cafés, station).
  let bestPoi: { poi: (typeof resort.pois)[number]; dist: number } | null = null;
  for (const poi of resort.pois) {
    if (!PLACE_KINDS.has(poi.kind)) continue;
    const d = haversine(lon, lat, poi.lon, poi.lat);
    if (!bestPoi || d < bestPoi.dist) bestPoi = { poi, dist: d };
  }

  let lift = nearestSegment(p, "lift");
  let piste = nearestSegment(p, "piste");
  if (fix.liveSegment) {
    const selected = fix.liveSegment.segId ? segmentById(fix.liveSegment.segId) : null;
    const selectedHit = selected ? segmentHit(p, selected) : null;
    lift = selectedHit?.seg.kind === "lift" ? selectedHit : null;
    piste = selectedHit && selectedHit.seg.kind !== "lift" ? selectedHit : null;
  }

  const poiRadius = slow ? POI_RADIUS_M : POI_RADIUS_MOVING_M;
  if (bestPoi && bestPoi.dist <= poiRadius) {
    const { poi, dist } = bestPoi;
    const category = poiCategory(poi.kind);
    return {
      kind: "poi",
      label: poiSentence(poi.name, poi.kind),
      shortLabel:
        poi.kind === "station"
          ? `Station · ${poi.name.replace(/^Station /, "")}`
          : `${category} · ${poi.name}`,
      category,
      name: poi.name,
      difficulty: null,
      liftType: null,
      poiKind: poi.kind,
      distanceM: Math.round(dist),
      ...pickEle(fix.ele, poi.ele),
      target: catalogItemForPoi(poi.id),
    };
  }

  const liftIn = lift && (fix.liveSegment || lift.dist <= LIFT_RADIUS_M) ? lift : null;
  const pisteIn = piste && (fix.liveSegment || piste.dist <= PISTE_RADIUS_M) ? piste : null;

  let chosen: { hit: SegHit; kind: "lift" | "piste" } | null = null;
  if (liftIn && pisteIn) {
    // Lifts and pistes often run side by side: the closest line wins.
    chosen =
      liftIn.dist <= pisteIn.dist ? { hit: liftIn, kind: "lift" } : { hit: pisteIn, kind: "piste" };
  } else if (liftIn) {
    chosen = { hit: liftIn, kind: "lift" };
  } else if (pisteIn) {
    chosen = { hit: pisteIn, kind: "piste" };
  }

  if (chosen?.kind === "lift") {
    const { seg, dist, ele } = chosen.hit;
    const type = liftLabel(seg.aerialway);
    return {
      kind: "lift",
      label: `Sur ${liftArticle(type)} ${type.toLowerCase()} ${seg.name}`,
      shortLabel: `${type} · ${seg.name}`,
      category: type,
      name: seg.name,
      difficulty: null,
      liftType: type,
      poiKind: null,
      distanceM: Math.round(dist),
      ...pickEle(fix.ele, ele),
      target: catalogItemForSegment(seg),
    };
  }

  if (chosen?.kind === "piste") {
    const { seg, dist, ele } = chosen.hit;
    const named = Boolean(seg.name) && seg.name !== "Liaison" && seg.kind !== "link";
    const word = difficultyWord(seg.difficulty);
    let label: string;
    let category: string;
    let shortLabel: string;
    if (!named) {
      label = "Sur une liaison";
      category = "Liaison";
      shortLabel = "Liaison";
    } else if (seg.difficulty === "park") {
      label = `Sur le snowpark ${seg.name}`;
      category = "Snowpark";
      shortLabel = `Snowpark · ${seg.name}`;
    } else if (seg.difficulty === "freeride") {
      label = `Sur l'itinéraire freeride ${seg.name}`;
      category = "Freeride";
      shortLabel = `Freeride · ${seg.name}`;
    } else if (word) {
      label = `Sur la piste ${word} ${seg.name}`;
      category = `Piste ${word}`;
      shortLabel = `Piste ${word} · ${seg.name}`;
    } else {
      label = `Sur la piste ${seg.name}`;
      category = "Piste";
      shortLabel = `Piste · ${seg.name}`;
    }
    return {
      kind: "piste",
      label,
      shortLabel,
      category,
      name: named ? seg.name : "Liaison",
      difficulty: seg.difficulty,
      liftType: null,
      poiKind: null,
      distanceM: Math.round(dist),
      ...pickEle(fix.ele, ele),
      target: named ? catalogItemForSegment(seg) : null,
    };
  }

  // Nothing within range: off-piste, near the domain or far away.
  if (fix.liveSegment) {
    lift = nearestSegment(p, "lift");
    piste = nearestSegment(p, "piste");
  }
  const candidates: { dist: number; name: string | null; ele: number }[] = [];
  if (lift) candidates.push({ dist: lift.dist, name: lift.seg.name, ele: lift.ele });
  if (piste)
    candidates.push({
      dist: piste.dist,
      name: piste.seg.name === "Liaison" ? null : piste.seg.name,
      ele: piste.ele,
    });
  for (const poi of resort.pois) {
    candidates.push({ dist: haversine(lon, lat, poi.lon, poi.lat), name: poi.name, ele: poi.ele });
  }
  candidates.sort((a, b) => a.dist - b.dist);
  const nearest = candidates[0] ?? null;

  if (nearest && nearest.dist <= DOMAIN_RADIUS_M) {
    const sector = nearest.name ? `secteur ${nearest.name}` : "secteur Isola 2000";
    return {
      kind: "off-piste",
      label: `Hors piste · ${sector}`,
      shortLabel: `Hors piste · ${sector}`,
      category: "Hors piste",
      name: nearest.name,
      difficulty: null,
      liftType: null,
      poiKind: null,
      distanceM: Math.round(nearest.dist),
      ...pickEle(fix.ele, nearest.ele),
      target: null,
    };
  }

  return {
    kind: "off-piste",
    label: "Hors domaine",
    shortLabel: "Hors domaine",
    category: "Hors domaine",
    name: null,
    difficulty: null,
    liftType: null,
    poiKind: null,
    distanceM: nearest ? Math.round(nearest.dist) : null,
    ...pickEle(fix.ele, null),
    target: null,
  };
}

/** "2 285 m" with a French thousands separator. */
export function formatAltitude(ele: number | null | undefined): string {
  if (ele == null || !Number.isFinite(ele)) return "—";
  return `${Math.round(ele)
    .toLocaleString("fr-FR")
    .replace(/[\u202f\u00a0]/g, " ")} m`;
}

/** Maximum plausible recreational ski speed: 130 km/h (36.1 m/s). Anything above is a GPS spike. */
export const MAX_PLAUSIBLE_SKI_SPEED_MPS = 36.1;

/**
 * Sanitizes a raw GPS speed sample (m/s) against indoor/network accuracy drift and GPS spikes.
 * Ignores noisy speed when accuracy > 25m, speed < 0.8 m/s (~2.9 km/h), or speed > 36.1 m/s (130 km/h).
 */
export function sanitizeGpsSpeed(
  rawSpeedMps: number | null | undefined,
  accuracyMeters: number | null | undefined,
): number {
  if (accuracyMeters != null && Number.isFinite(accuracyMeters) && accuracyMeters > 25) {
    return 0;
  }
  if (
    rawSpeedMps == null ||
    !Number.isFinite(rawSpeedMps) ||
    rawSpeedMps < 0.8 ||
    rawSpeedMps > MAX_PLAUSIBLE_SKI_SPEED_MPS
  ) {
    return 0;
  }
  return rawSpeedMps;
}

/**
 * Validates an outing GPS sample before updating maxSpeed, distance, or vertical stats.
 * Rejects teleport jumps (> 130 km/h direct or implied), poor accuracy (> 25m), or dt < 1s.
 */
export function isValidOutingSample(sample: {
  dtMs: number;
  distM: number;
  speedMps: number;
  accuracy?: number | null;
}): boolean {
  if (!Number.isFinite(sample.dtMs) || sample.dtMs < 1000) return false;
  if (sample.accuracy != null && Number.isFinite(sample.accuracy) && sample.accuracy > 25) {
    return false;
  }
  if (!Number.isFinite(sample.speedMps) || sample.speedMps < 0 || sample.speedMps > MAX_PLAUSIBLE_SKI_SPEED_MPS) {
    return false;
  }
  const impliedSpeedMps = sample.distM / (sample.dtMs / 1000);
  if (!Number.isFinite(impliedSpeedMps) || impliedSpeedMps > MAX_PLAUSIBLE_SKI_SPEED_MPS) {
    return false;
  }
  return true;
}

/**
 * Speed tile: "28 km/h", "À l'arrêt" (< 1 km/h, poor indoor accuracy > 30m, or stale fix > 20s)
 * or "—" when unknown. Input is m/s.
 */
export function formatFriendSpeed(
  speedMps: number | null | undefined,
  opts?: {
    accuracy?: number | null;
    lastFixAt?: string | null;
    nowMs?: number;
  },
): string {
  if (opts?.accuracy != null && Number.isFinite(opts.accuracy) && opts.accuracy > 30) {
    return "À l'arrêt";
  }
  if (opts?.lastFixAt && opts.nowMs != null) {
    const fixTs = new Date(opts.lastFixAt).getTime();
    if (Number.isFinite(fixTs) && opts.nowMs - fixTs > 20_000) {
      return "À l'arrêt";
    }
  }
  if (speedMps == null || !Number.isFinite(speedMps) || speedMps < 0 || speedMps > MAX_PLAUSIBLE_SKI_SPEED_MPS) return "—";
  const kmh = speedMps * 3.6;
  if (kmh < 1) return "À l'arrêt";
  return `${Math.round(kmh)} km/h`;
}

/** Distance tile: "420 m", "1,4 km" or "—". */
export function formatFriendDistance(meters: number | null | undefined): string {
  if (meters == null || !Number.isFinite(meters) || meters < 0) return "—";
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${(km >= 10 ? km.toFixed(0) : km.toFixed(1)).replace(".", ",")} km`;
}

/** Freshness tile: "à l'instant", "il y a 18 s", "il y a 3 min", "il y a 2 h". */
export function formatFreshness(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "—";
  const sec = Math.max(0, Math.round((nowMs - t) / 1000));
  if (sec < 10) return "à l'instant";
  if (sec < 60) return `il y a ${sec} s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.floor(h / 24)} j`;
}

/** Straight-line distance between the user and a friend, or null if either position is unknown. */
export function distanceBetween(
  a: { lon: number; lat: number } | null | undefined,
  b: { lon: number | null; lat: number | null } | null | undefined,
): number | null {
  if (!a || !b || b.lon == null || b.lat == null) return null;
  return haversine(a.lon, a.lat, b.lon, b.lat);
}
