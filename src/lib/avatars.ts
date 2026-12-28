export type AvatarId =
  | "skier"
  | "snowboard"
  | "fox"
  | "bear"
  | "penguin"
  | "wolf"
  | "deer"
  | "eagle"
  | "mountain"
  | "snowflake";

export type SkierAvatar = {
  id: AvatarId;
  emoji: string;
  label: string;
};

export const SKIER_AVATARS: readonly SkierAvatar[] = [
  { id: "skier", emoji: "⛷️", label: "Skieur" },
  { id: "snowboard", emoji: "🏂", label: "Snowboard" },
  { id: "fox", emoji: "🦊", label: "Renard" },
  { id: "bear", emoji: "🐻‍❄️", label: "Ours" },
  { id: "penguin", emoji: "🐧", label: "Pingouin" },
  { id: "wolf", emoji: "🐺", label: "Loup" },
  { id: "deer", emoji: "🦌", label: "Chamois" },
  { id: "eagle", emoji: "🦅", label: "Aigle" },
  { id: "mountain", emoji: "🏔️", label: "Sommet" },
  { id: "snowflake", emoji: "❄️", label: "Flocon" },
] as const;

const AVATAR_MAP = new Map<string, SkierAvatar>(
  SKIER_AVATARS.map((a) => [a.id, a]),
);

export const AVATAR_STORAGE_KEY = "isola.skierAvatar.v1";

/** Validates an untrusted avatar value; returns null if empty or unknown. */
export function sanitizeAvatarId(raw: unknown): AvatarId | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  return AVATAR_MAP.has(trimmed) ? (trimmed as AvatarId) : null;
}

/** Returns the emoji for a valid avatar id, or null when not set. */
export function getAvatarEmoji(avatarId: string | null | undefined): string | null {
  if (!avatarId) return null;
  return AVATAR_MAP.get(avatarId)?.emoji ?? null;
}

/** Returns the avatar metadata for a valid avatar id, or null. */
export function getAvatarMeta(avatarId: string | null | undefined): SkierAvatar | null {
  if (!avatarId) return null;
  return AVATAR_MAP.get(avatarId) ?? null;
}

/**
 * Display badge text for a skier marker or avatar circle:
 * returns the chosen emoji if valid, otherwise the uppercase first initial.
 */
export function skierBadgeGlyph(
  name: string,
  avatarId?: string | null,
): { text: string; isEmoji: boolean } {
  const emoji = getAvatarEmoji(avatarId);
  if (emoji) return { text: emoji, isEmoji: true };
  const initial = name.trim().slice(0, 1).toUpperCase() || "S";
  return { text: initial, isEmoji: false };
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
