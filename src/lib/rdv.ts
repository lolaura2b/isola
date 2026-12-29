import { isFoodPoi, searchCatalogItems } from "./domain-helpers.ts";
import type { MeetupCandidate } from "./meetup.ts";
import { arrivalOf, catalog, pois, type CatalogItem, type Difficulty } from "./network.ts";
import { PING_TTL_MS, type SessionMessage, type SessionPing } from "./sessions-types.ts";
import { diffLabel, liftLabel, poiLabel } from "./ski.ts";

/**
 * Rendez-vous messages travel as ordinary chat text: "📍 RDV : Chalet Belvédère".
 * Older clients simply display that sentence; newer ones turn it into a card.
 * An earlier version could append a time ("📍 RDV : Chalet Belvédère · 12h30");
 * such messages are still recognised, and the time is ignored.
 */
export const RDV_PREFIX = "📍 RDV : ";
const RDV_SEP = " · ";
const RDV_NOW = "Maintenant";

export type RdvKind = "food" | "station" | "lift" | "piste";
export type RdvFilter = "all" | "food" | "lift" | "piste";

export type RdvSpot = {
  id: string;
  /** Unique, human-readable place label used in the message. */
  label: string;
  name: string;
  kind: RdvKind;
  subtitle: string;
  lon: number;
  lat: number;
  aerialway: string | null;
  difficulty: Difficulty | null;
};

export type Rdv = { spot: RdvSpot };

function kindOf(item: CatalogItem): RdvKind | null {
  if (item.kind === "lift") return "lift";
  if (item.kind === "piste") return "piste";
  if (isFoodPoi(item)) return "food";
  if (item.poiKind === "station") return "station";
  return null;
}

function baseLabel(item: CatalogItem, kind: RdvKind): string {
  if (kind === "lift") return `Départ ${item.name}`;
  if (kind === "piste") return `Haut de ${item.name}`;
  if (kind === "station") return "Front de Neige";
  return item.name;
}

function subtitleOf(item: CatalogItem, kind: RdvKind): string {
  if (kind === "lift") return `${liftLabel(item.aerialway)} · départ`;
  if (kind === "piste") {
    if (item.difficulty === "freeride" || item.difficulty === "park")
      return `${diffLabel(item.difficulty)} · départ`;
    return item.difficulty
      ? `Piste ${diffLabel(item.difficulty).toLowerCase()} · départ`
      : "Piste · départ";
  }
  if (kind === "station") return "Station Isola 2000";
  return poiLabel(item.poiKind);
}

let spotCache: {
  list: RdvSpot[];
  byId: Map<string, RdvSpot>;
  byLabel: Map<string, RdvSpot>;
} | null = null;

function spots() {
  if (spotCache) return spotCache;
  const list: RdvSpot[] = [];
  const byId = new Map<string, RdvSpot>();
  const byLabel = new Map<string, RdvSpot>();
  for (const item of [...pois, ...catalog]) {
    const kind = kindOf(item);
    if (!kind) continue;
    const subtitle = subtitleOf(item, kind);
    let label = baseLabel(item, kind).trim();
    if (byLabel.has(label)) label = `${label} (${subtitle.split(RDV_SEP)[0]})`;
    for (let n = 2; byLabel.has(label); n++) label = `${baseLabel(item, kind).trim()} ${n}`;
    const pt = arrivalOf(item);
    const spot: RdvSpot = {
      id: item.id,
      label,
      name: kind === "station" ? label : item.name,
      kind,
      subtitle,
      lon: pt.lon,
      lat: pt.lat,
      aerialway: item.aerialway,
      difficulty: item.difficulty,
    };
    list.push(spot);
    byId.set(spot.id, spot);
    byLabel.set(label, spot);
  }
  spotCache = { list, byId, byLabel };
  return spotCache;
}

export function rdvSpots(): RdvSpot[] {
  return spots().list;
}

export function rdvSpotForMeetup(candidate: Pick<MeetupCandidate, "id">): RdvSpot | null {
  const id = candidate.id.startsWith("lift-base:")
    ? candidate.id.slice("lift-base:".length)
    : candidate.id;
  return spots().byId.get(id) ?? null;
}

const KIND_ORDER: Record<RdvKind, number> = { food: 0, station: 1, lift: 2, piste: 3 };

export function searchRdvSpots(query: string, filter: RdvFilter = "all", limit = 30): RdvSpot[] {
  const { byId } = spots();
  const found: RdvSpot[] = [];
  for (const item of searchCatalogItems(query, filter)) {
    const spot = byId.get(item.id);
    if (spot) found.push(spot);
  }
  if (!query.trim()) {
    found.sort(
      (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name, "fr"),
    );
  }
  if (!query.trim() && filter === "all") {
    // Mix restaurants and lifts so both show up before typing.
    const food = found.filter((s) => s.kind === "food" || s.kind === "station");
    const lifts = found.filter((s) => s.kind === "lift");
    const mixed: RdvSpot[] = [];
    for (let i = 0; i < Math.max(food.length, lifts.length); i++) {
      if (food[i]) mixed.push(food[i]);
      if (lifts[i]) mixed.push(lifts[i]);
    }
    return [...mixed, ...found.filter((s) => s.kind === "piste")].slice(0, limit);
  }
  return found.slice(0, limit);
}

const CLOCK_RE = /^([01]?\d|2[0-3])h([0-5]\d)$/;

function isValidTime(time: string): boolean {
  return time === RDV_NOW || CLOCK_RE.test(time);
}

export function encodeRdv(spot: Pick<RdvSpot, "label">): string {
  return `${RDV_PREFIX}${spot.label}`;
}

/** Returns null for any ordinary message, which is then shown as plain text. */
export function decodeRdv(body: string): Rdv | null {
  const text = body.trim();
  if (!text.startsWith(RDV_PREFIX)) return null;
  const rest = text.slice(RDV_PREFIX.length);
  const { byLabel } = spots();
  const plain = byLabel.get(rest);
  if (plain) return { spot: plain };
  const cut = rest.lastIndexOf(RDV_SEP);
  if (cut <= 0) return null;
  const spot = byLabel.get(rest.slice(0, cut));
  const time = rest.slice(cut + RDV_SEP.length);
  if (!spot || !isValidTime(time)) return null;
  return { spot };
}

export function rdvReply(spot: Pick<RdvSpot, "label">): string {
  return `👍 J'arrive : ${spot.label}`;
}

/** Whether `meId` already answered "J'arrive" after the rendez-vous at `index`. */
export function hasRepliedToRdv(
  messages: SessionMessage[],
  index: number,
  meId: string | undefined,
  spot: Pick<RdvSpot, "label">,
): boolean {
  const reply = rdvReply(spot);
  for (let i = index + 1; i < messages.length; i++) {
    const m = messages[i];
    if (m.memberId === meId && m.body === reply) return true;
    if (decodeRdv(m.body)?.spot.label === spot.label) return false;
  }
  return false;
}

/** A rendez-vous stays on the map for 30 minutes after it was sent, like a ping. */
export function rdvActiveUntil(createdAt: string): number {
  const start = new Date(createdAt).getTime();
  if (!Number.isFinite(start)) return 0;
  return start + PING_TTL_MS;
}

export const RDV_PIN_PREFIX = "rdv:";

/** Latest active rendez-vous of each conversation, shown as a map pin to its participants only. */
export function activeRdvPins(
  messages: SessionMessage[],
  meId: string | undefined,
  nowMs: number = Date.now(),
): SessionPing[] {
  if (!meId) return [];
  const latest = new Map<string, { msg: SessionMessage; rdv: Rdv }>();
  for (const msg of messages) {
    if (msg.recipientId && msg.memberId !== meId && msg.recipientId !== meId) continue;
    const rdv = decodeRdv(msg.body);
    if (!rdv) continue;
    const thread = !msg.recipientId
      ? "group"
      : msg.memberId === meId
        ? msg.recipientId
        : msg.memberId;
    latest.set(thread, { msg, rdv });
  }
  const pins: SessionPing[] = [];
  for (const { msg, rdv } of latest.values()) {
    if (rdvActiveUntil(msg.createdAt) < nowMs) continue;
    const { spot } = rdv;
    pins.push({
      id: `${RDV_PIN_PREFIX}${msg.id}`,
      memberId: msg.memberId,
      memberName: msg.memberName,
      colorIndex: msg.colorIndex,
      kind: spot.kind === "food" ? "resto" : spot.kind === "lift" ? "lift" : "meet",
      label: `RDV : ${spot.label}`,
      lon: spot.lon,
      lat: spot.lat,
      segName: null,
      createdAt: msg.createdAt,
    });
  }
  return pins;
}
