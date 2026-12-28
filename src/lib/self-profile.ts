import { AVATAR_STORAGE_KEY, sanitizeAvatarId, type AvatarId } from "./avatars.ts";

/**
 * Persistent personal skier profile ("Mon profil").
 * Works standalone, even when the user is not in a group session.
 */
export type SelfProfile = {
  name: string;
  avatar: AvatarId | null;
};

export const SELF_PROFILE_STORAGE_KEY = "isola-piste:self-profile";
/** Legacy key written by create/join session forms before the personal profile existed. */
export const LEGACY_NAME_STORAGE_KEY = "isola-piste-name-v1";
/** Legacy key written by the avatar picker before the personal profile existed. */
export const LEGACY_AVATAR_STORAGE_KEY = AVATAR_STORAGE_KEY;
/** Active group session credentials (fallback source for name/avatar). */
export const SESSION_CREDS_STORAGE_KEY = "isola-session-creds-v1";

export const SELF_NAME_MAX_LENGTH = 22;

export type ProfileStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

function defaultStorage(): ProfileStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Trims and caps a skier name; returns "" when empty or not a string. */
export function sanitizeSelfName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, SELF_NAME_MAX_LENGTH);
}

function safeGet(store: ProfileStorage, key: string): string | null {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(store: ProfileStorage, key: string, value: string): void {
  try {
    store.setItem(key, value);
  } catch {
    // ignore quota / private mode errors
  }
}

function safeRemove(store: ProfileStorage, key: string): void {
  try {
    store.removeItem(key);
  } catch {
    // ignore
  }
}

function parseProfile(raw: string | null): SelfProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as { name?: unknown; avatar?: unknown };
    return { name: sanitizeSelfName(obj.name), avatar: sanitizeAvatarId(obj.avatar) };
  } catch {
    return null;
  }
}

function readSessionCredsProfile(store: ProfileStorage): SelfProfile | null {
  const raw = safeGet(store, SESSION_CREDS_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { name?: unknown; avatar?: unknown } | null;
    if (!parsed || typeof parsed !== "object") return null;
    return { name: sanitizeSelfName(parsed.name), avatar: sanitizeAvatarId(parsed.avatar) };
  } catch {
    return null;
  }
}

/**
 * Reads the personal profile.
 * If the new key is missing, migrates seamlessly from the legacy name/avatar keys
 * (and, as a last resort, from an active session's credentials), then persists
 * the migrated profile under the new key.
 */
export function loadSelfProfile(storage: ProfileStorage | null = defaultStorage()): SelfProfile {
  if (!storage) return { name: "", avatar: null };
  const current = parseProfile(safeGet(storage, SELF_PROFILE_STORAGE_KEY));
  if (current) return current;

  let name = sanitizeSelfName(safeGet(storage, LEGACY_NAME_STORAGE_KEY));
  let avatar = sanitizeAvatarId(safeGet(storage, LEGACY_AVATAR_STORAGE_KEY));

  if (!name || !avatar) {
    const creds = readSessionCredsProfile(storage);
    if (creds) {
      if (!name) name = creds.name;
      if (!avatar) avatar = creds.avatar;
    }
  }

  const migrated: SelfProfile = { name, avatar };
  if (name || avatar) {
    safeSet(storage, SELF_PROFILE_STORAGE_KEY, JSON.stringify(migrated));
  }
  return migrated;
}

/**
 * Saves the personal profile and mirrors it to the legacy keys so older code
 * paths (create/join pre-fill) keep seeing the same name and avatar.
 */
export function saveSelfProfile(
  profile: { name?: unknown; avatar?: unknown },
  storage: ProfileStorage | null = defaultStorage(),
): SelfProfile {
  const clean: SelfProfile = {
    name: sanitizeSelfName(profile.name),
    avatar: sanitizeAvatarId(profile.avatar),
  };
  if (!storage) return clean;
  safeSet(storage, SELF_PROFILE_STORAGE_KEY, JSON.stringify(clean));
  if (clean.name) safeSet(storage, LEGACY_NAME_STORAGE_KEY, clean.name);
  else safeRemove(storage, LEGACY_NAME_STORAGE_KEY);
  if (clean.avatar) safeSet(storage, LEGACY_AVATAR_STORAGE_KEY, clean.avatar);
  else safeRemove(storage, LEGACY_AVATAR_STORAGE_KEY);
  return clean;
}

/** Label shown in the "Moi" pill on the map. */
export function selfMarkerLabel(name: string | null | undefined): string {
  const clean = sanitizeSelfName(name);
  if (!clean) return "Moi";
  const first = clean.split(" ")[0] || clean;
  return `Moi · ${first}`;
}
