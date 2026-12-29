import { formatKm, haversine } from "./geo.ts";
import {
  PING_TTL_MS,
  QUICK_PINGS,
  isPingFresh,
  type QuickPingKind,
  type SessionMember,
  type SessionPing,
} from "./sessions-types.ts";

/** SOS travels as the historical "help" ping, so older apps and Android alerts still show it. */
export const SOS_KIND: QuickPingKind = "help";
export const SOS_LABEL = "🆘 SOS · J'ai besoin d'aide";
export const SOS_TTL_MS = PING_TTL_MS;

type Position = { lon: number | null; lat: number | null; segName?: string | null };

export function isSos(ping: Pick<SessionPing, "kind"> | null | undefined): boolean {
  return ping?.kind === SOS_KIND;
}

export function sosPayload(fix: Position | null | undefined): {
  kind: QuickPingKind;
  label: string;
  lon: number | null;
  lat: number | null;
  segName: string | null;
} {
  const ok = fix != null && Number.isFinite(fix.lon) && Number.isFinite(fix.lat);
  return {
    kind: SOS_KIND,
    label: SOS_LABEL,
    lon: ok ? fix.lon : null,
    lat: ok ? fix.lat : null,
    segName: ok ? (fix.segName ?? null) : null,
  };
}

/** Emoji for any ping kind, including the retired quick pings and unknown kinds. */
export function pingGlyph(kind: string): string {
  return QUICK_PINGS.find((p) => p.kind === kind)?.emoji ?? "📍";
}

/**
 * Live SOS alerts, newest first, at most one per skier.
 * An SOS sent before any GPS fix borrows the sender's latest known position.
 */
export function activeSos(
  pings: readonly SessionPing[],
  members: readonly Pick<SessionMember, "id" | "lon" | "lat" | "segName">[] = [],
  nowMs: number = Date.now(),
): SessionPing[] {
  const byMember = new Map<string, SessionPing>();
  for (const p of pings) {
    if (!isSos(p) || !isPingFresh(p.createdAt, nowMs)) continue;
    const prev = byMember.get(p.memberId);
    if (!prev || new Date(p.createdAt).getTime() > new Date(prev.createdAt).getTime()) {
      byMember.set(p.memberId, p);
    }
  }
  return [...byMember.values()]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((p) => {
      if (p.lon != null && p.lat != null) return p;
      const m = members.find((x) => x.id === p.memberId);
      if (m?.lon == null || m.lat == null) return p;
      return { ...p, lon: m.lon, lat: m.lat, segName: p.segName ?? m.segName ?? null };
    });
}

export function sosDistanceLabel(
  from: { lon: number; lat: number } | null | undefined,
  sos: Pick<SessionPing, "lon" | "lat">,
): string | null {
  if (!from || sos.lon == null || sos.lat == null) return null;
  const d = haversine(from.lon, from.lat, sos.lon, sos.lat);
  if (!Number.isFinite(d)) return null;
  return d < 30 ? "Tout près de toi" : `À ${formatKm(d)}`;
}

export function sosFirstName(name: string): string {
  const clean = name.trim();
  return clean.split(/\s+/)[0] || clean || "Un ami";
}

/**
 * Keeps a just-sent or just-cancelled ping from being undone by a sync
 * that was already on its way.
 */
export class PingOverrides {
  private added = new Map<string, { ping: SessionPing; at: number }>();
  private removed = new Map<string, number>();

  add(ping: SessionPing, at: number = Date.now()) {
    this.added.set(ping.id, { ping, at });
  }

  remove(id: string, at: number = Date.now()) {
    this.added.delete(id);
    this.removed.set(id, at);
  }

  clear() {
    this.added.clear();
    this.removed.clear();
  }

  apply(serverPings: SessionPing[], syncStartedAt: number): SessionPing[] {
    for (const [id, e] of this.added) if (syncStartedAt > e.at) this.added.delete(id);
    for (const [id, at] of this.removed) if (syncStartedAt > at) this.removed.delete(id);
    if (this.added.size === 0 && this.removed.size === 0) return serverPings;
    const out = serverPings.filter((p) => !this.removed.has(p.id));
    for (const [id, e] of this.added) {
      if (!out.some((p) => p.id === id)) out.unshift(e.ping);
    }
    return out;
  }
}
