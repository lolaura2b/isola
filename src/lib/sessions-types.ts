export type SessionRole = "admin" | "member";

export type QuickPingKind = "meet" | "resto" | "pause" | "lift" | "help";

export const PING_TTL_MS = 30 * 60 * 1000;

export type QuickPingPreset = {
  kind: QuickPingKind;
  emoji: string;
  label: string;
  shortLabel: string;
  urgent?: boolean;
};

export const QUICK_PINGS: QuickPingPreset[] = [
  { kind: "meet", emoji: "📍", label: "Rejoins-moi ici", shortLabel: "Rejoins-moi" },
  { kind: "resto", emoji: "🍽️", label: "Je suis au resto", shortLabel: "Au resto" },
  { kind: "pause", emoji: "☕", label: "Pause café", shortLabel: "Pause" },
  { kind: "lift", emoji: "🚡", label: "En bas de la remontée", shortLabel: "Remontée" },
  { kind: "help", emoji: "🆘", label: "Besoin d'aide", shortLabel: "Aide", urgent: true },
];

export type SessionFixInput = {
  lon: number;
  lat: number;
  speed?: number | null;
  heading?: number | null;
  accuracy?: number | null;
  segName?: string | null;
  segKind?: string | null;
};

export type SessionMember = {
  id: string;
  name: string;
  avatar?: string | null;
  colorIndex: number;
  role: SessionRole;
  lon: number | null;
  lat: number | null;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  segName: string | null;
  segKind: string | null;
  /** Resolved locally on the receiving device; never sent to the server. */
  liveSegment?: { segId: string | null };
  gpsActive: boolean;
  lastFixAt: string | null;
  lastSeenAt: string;
};

export type SessionPing = {
  id: string;
  memberId: string;
  memberName: string;
  colorIndex: number;
  kind: QuickPingKind;
  label: string;
  lon: number | null;
  lat: number | null;
  segName: string | null;
  createdAt: string;
};

export type SessionMessage = {
  id: string;
  memberId: string;
  memberName: string;
  colorIndex: number;
  recipientId?: string | null;
  body: string;
  createdAt: string;
};

export type SessionCredentials = {
  code: string;
  memberId: string;
  token: string;
  name: string;
  avatar?: string | null;
  role: SessionRole;
  colorIndex: number;
};

export type SessionSyncPayload = {
  code: string;
  expiresAt: string;
  serverTime: string;
  me: {
    id: string;
    name?: string;
    avatar?: string | null;
    role: SessionRole;
    colorIndex: number;
  };
  members: SessionMember[];
  pings: SessionPing[];
  messages: SessionMessage[];
};

export function isPingFresh(createdAt: string, nowMs: number = Date.now()): boolean {
  const ts = new Date(createdAt).getTime();
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts <= PING_TTL_MS;
}

export function formatRelativeTime(iso: string | null, nowMs: number): { text: string; stale: boolean } {
  if (!iso) return { text: "Position en attente", stale: true };
  const diffSec = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 35) return { text: "En direct", stale: false };
  if (diffSec < 60) return { text: `il y a ${diffSec} s`, stale: false };
  const min = Math.round(diffSec / 60);
  if (min < 60) return { text: `il y a ${min} min`, stale: true };
  const h = Math.round(min / 60);
  return { text: `il y a ${h} h`, stale: true };
}
