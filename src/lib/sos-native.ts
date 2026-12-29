import { getIsolaNative, type IsolaNativeApi } from "./native-bridge.ts";

/** Android app that rings the SOS alarm itself while in the background. */
export function nativeSos(api: IsolaNativeApi | null = getIsolaNative()): IsolaNativeApi | null {
  if (!api || typeof api.sosAlarmSupported !== "function") return null;
  try {
    return api.sosAlarmSupported() ? api : null;
  } catch {
    return null;
  }
}

function call<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** True while the background service owns the SOS alarm. */
export function nativeOwnsSos(api: IsolaNativeApi | null): boolean {
  if (!api) return false;
  const foreground = call(() => api.isForeground?.() ?? true, true);
  const tracking = call(() => api.isTrackingEnabled?.() ?? false, false);
  return !foreground && tracking;
}

/** SOS ids the page should ring for. */
export function pageSosAlarmIds(ids: readonly string[], api: IsolaNativeApi | null): string[] {
  if (!api) return [...ids];
  if (nativeOwnsSos(api)) return [];
  return ids.filter((id) => !call(() => api.sosWasAlarmed?.(id) ?? false, false));
}

export function markNativeSosSeen(ids: readonly string[], api: IsolaNativeApi | null) {
  if (!api || nativeOwnsSos(api)) return;
  for (const id of ids) call(() => api.markSosSeen?.(id), undefined);
}

export function takeNativeSosOpen(api: IsolaNativeApi | null): string | null {
  if (!api) return null;
  return call(() => api.takeSosOpen?.() ?? "", "") || null;
}
