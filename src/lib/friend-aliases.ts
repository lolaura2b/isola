export const ALIASES_STORAGE_KEY = "isola.friendAliases.v1";

export type FriendAliasMap = Record<string, string>;

export function aliasKey(sessionCode: string | null | undefined, memberId: string): string {
  const code = (sessionCode ?? "").trim().toUpperCase();
  return code ? `${code}:${memberId}` : memberId;
}

export function sanitizeAlias(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, " ").trim().slice(0, 22);
}

/**
 * Resolves the display name for a session member, preferring any local
 * user-defined nickname for that member in the current session.
 */
export function resolveDisplayName(
  member: { id: string; name: string },
  sessionCode: string | null | undefined,
  aliases: FriendAliasMap,
): string {
  const scoped = aliases[aliasKey(sessionCode, member.id)];
  if (scoped && scoped.trim()) return scoped.trim();
  const bare = aliases[member.id];
  if (bare && bare.trim()) return bare.trim();
  return member.name;
}

export function loadFriendAliases(): FriendAliasMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(ALIASES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const clean: FriendAliasMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) {
        clean[k] = sanitizeAlias(v);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveFriendAliases(aliases: FriendAliasMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ALIASES_STORAGE_KEY, JSON.stringify(aliases));
  } catch {
    // ignore storage quota errors
  }
}
