import type { IsolaNativeApi } from "./native-bridge.ts";

export const APP_OFF_STORAGE_KEY = "isola-piste:app-off-v1";

export interface SimpleStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AutoStopContext {
  hasRunningOuting: boolean;
  inSession: boolean;
  hasActiveSos: boolean;
}

/**
 * Returns true when GPS should turn itself off after finishing an outing or
 * leaving a live session. Paused outings count as not running.
 */
export function shouldAutoStopGps(ctx: AutoStopContext): boolean {
  return !ctx.hasRunningOuting && !ctx.inSession && !ctx.hasActiveSos;
}

export function loadAppOff(store: SimpleStorage | null): boolean {
  if (!store) return false;
  try {
    return store.getItem(APP_OFF_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveAppOff(store: SimpleStorage | null, off: boolean): void {
  if (!store) return;
  try {
    if (off) store.setItem(APP_OFF_STORAGE_KEY, "1");
    else store.removeItem(APP_OFF_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isAppOffNow(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return loadAppOff(window.localStorage);
  } catch {
    return false;
  }
}

/** Reads the current native tracking state safely (returns null if unavailable). */
export function readNativeTracking(native: IsolaNativeApi | null): boolean | null {
  if (!native || typeof native.isTrackingEnabled !== "function") return null;
  try {
    return Boolean(native.isTrackingEnabled());
  } catch {
    return null;
  }
}

/** Reads and consumes a pending notification-stop timestamp from Android 1.7+. */
export function readNativeStoppedAt(native: IsolaNativeApi | null, nowMs: number): number | null {
  if (!native || typeof native.takeStoppedAt !== "function") return null;
  try {
    const ts = Number(native.takeStoppedAt());
    if (!Number.isFinite(ts) || ts <= 0 || ts > nowMs + 60_000) return null;
    return ts;
  } catch {
    return null;
  }
}

export interface QuitAppDeps {
  native: IsolaNativeApi | null;
  storage: SimpleStorage | null;
  pauseOuting: () => void;
  stopGps: () => void;
  shutdownSession: () => Promise<void>;
  enterOffScreen: () => void;
}

/**
 * Full quit sequence:
 * 1. Drain, pause and save the outing;
 * 2. Stop GPS and native tracking immediately;
 * 3. Abort in-flight syncs, stop polling, send one final gpsActive:false sync (non-blocking);
 * 4. Close the native task on APK 1.7+ (exitApp), or show the persisted off screen on 1.6 / web.
 */
export async function executeAppQuit(deps: QuitAppDeps): Promise<"exited" | "off-screen"> {
  deps.pauseOuting();
  deps.stopGps();
  try {
    deps.native?.setTrackingEnabled?.(false);
  } catch {
    // ignore bridge errors
  }

  try {
    await deps.shutdownSession();
  } catch {
    // never block quitting when offline
  }

  if (deps.native && typeof deps.native.exitApp === "function") {
    saveAppOff(deps.storage, false);
    try {
      deps.native.exitApp();
      return "exited";
    } catch {
      // fall through to the off screen if the native call fails
    }
  }

  saveAppOff(deps.storage, true);
  deps.enterOffScreen();
  return "off-screen";
}
