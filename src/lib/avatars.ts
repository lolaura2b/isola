export type AvatarId =
  | "helmet-cyan"
  | "beanie-orange"
  | "ponytail-pink"
  | "beard-navy"
  | "shades-gold"
  | "freestyle-dark"
  | "braids-teal"
  | "beanie-green"
  | "junior-yellow"
  | "retro-red";

export type SkierAvatar = {
  id: AvatarId;
  label: string;
  bg: string;
};

export const SKIER_AVATARS: readonly SkierAvatar[] = [
  { id: "helmet-cyan", label: "Casque cyan", bg: "#e0f2fe" },
  { id: "beanie-orange", label: "Bonnet orange", bg: "#ffedd5" },
  { id: "ponytail-pink", label: "Skieuse", bg: "#ffe4e6" },
  { id: "beard-navy", label: "Barbu", bg: "#dbeafe" },
  { id: "shades-gold", label: "Lunettes", bg: "#fef3c7" },
  { id: "freestyle-dark", label: "Freestyle", bg: "#e2e8f0" },
  { id: "braids-teal", label: "Tresses", bg: "#ccfbf1" },
  { id: "beanie-green", label: "Bonnet vert", bg: "#dcfce7" },
  { id: "junior-yellow", label: "Junior", bg: "#fef9c3" },
  { id: "retro-red", label: "Rétro", bg: "#fee2e2" },
] as const;

const AVATAR_MAP = new Map<string, SkierAvatar>(
  SKIER_AVATARS.map((a) => [a.id, a]),
);

/**
 * Backward-compatibility mapping from legacy v1 emoji avatar IDs to the new
 * illustrated character heads so live sessions never break during rollout.
 */
const LEGACY_AVATAR_MAP: Record<string, AvatarId> = {
  skier: "helmet-cyan",
  snowboard: "freestyle-dark",
  fox: "beanie-orange",
  bear: "beard-navy",
  penguin: "junior-yellow",
  wolf: "shades-gold",
  deer: "beanie-green",
  eagle: "retro-red",
  mountain: "braids-teal",
  snowflake: "ponytail-pink",
};

export const AVATAR_STORAGE_KEY = "isola.skierAvatar.v1";

/** Validates an untrusted avatar value; maps legacy IDs cleanly; returns null if empty or unknown. */
export function sanitizeAvatarId(raw: unknown): AvatarId | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (AVATAR_MAP.has(trimmed)) return trimmed as AvatarId;
  if (trimmed in LEGACY_AVATAR_MAP) return LEGACY_AVATAR_MAP[trimmed];
  return null;
}

/** Returns the avatar metadata for a valid (or legacy) avatar id, or null. */
export function getAvatarMeta(avatarId: string | null | undefined): SkierAvatar | null {
  const id = sanitizeAvatarId(avatarId);
  if (!id) return null;
  return AVATAR_MAP.get(id) ?? null;
}

/**
 * Display fallback initial for a skier when no illustrated avatar is chosen.
 */
export function skierBadgeGlyph(
  name: string,
  avatarId?: string | null,
): { text: string; avatarId: AvatarId | null } {
  const resolved = sanitizeAvatarId(avatarId);
  const initial = name.trim().slice(0, 1).toUpperCase() || "S";
  return { text: initial, avatarId: resolved };
}

export function loadSavedAvatar(): AvatarId | null {
  if (typeof window === "undefined") return null;
  try {
    return sanitizeAvatarId(window.localStorage.getItem(AVATAR_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveSavedAvatar(avatar: AvatarId | null): void {
  if (typeof window === "undefined") return;
  try {
    if (avatar) {
      window.localStorage.setItem(AVATAR_STORAGE_KEY, avatar);
    } else {
      window.localStorage.removeItem(AVATAR_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}
