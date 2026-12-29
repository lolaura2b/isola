import { haversine } from "./geo.ts";
import type { SessionFixInput, SessionMember } from "./sessions-types.ts";

/** Refresh pace while someone in the group is moving. */
export const LIVE_POLL_MS = 1500;
/** Refresh pace while the group is idle. */
export const IDLE_POLL_MS = 3000;
/** Refresh pace while nobody else is in the group. */
export const ALONE_POLL_MS = 5000;
/** Shortest gap between two position uploads triggered by movement. */
export const PUSH_MIN_GAP_MS = 1200;
export const SYNC_TIMEOUT_MS = 8000;
export const MOVING_HOLD_MS = 20_000;
export const MOVING_SPEED_MPS = 1;
export const MOVING_DISTANCE_M = 8;
/** A fix older than this is never uploaded for the first time by the Android web layer. */
export const NATIVE_FIX_MAX_AGE_MS = 6000;

export function nextPollDelay(input: {
  hasOthers: boolean;
  moving: boolean;
  failures: number;
}): number {
  if (input.failures > 0) {
    return Math.min(10_000, 2000 * 2 ** Math.min(input.failures - 1, 3));
  }
  if (!input.hasOthers) return ALONE_POLL_MS;
  return input.moving ? LIVE_POLL_MS : IDLE_POLL_MS;
}

export function isMovingSample(
  prev: { lon: number; lat: number } | null,
  next: { lon: number; lat: number; speed?: number | null; accuracy?: number | null },
): boolean {
  if (next.speed != null && Number.isFinite(next.speed) && next.speed >= MOVING_SPEED_MPS)
    return true;
  if (!prev) return false;
  const acc = next.accuracy != null && Number.isFinite(next.accuracy) ? next.accuracy : 10;
  const threshold = Math.max(MOVING_DISTANCE_M, Math.min(acc, 40) * 0.6);
  return haversine(prev.lon, prev.lat, next.lon, next.lat) > threshold;
}

/** Delay before uploading a freshly received moving fix. */
export function pushDelay(nowMs: number, lastSyncStartMs: number): number {
  return Math.max(0, PUSH_MIN_GAP_MS - (nowMs - lastSyncStartMs));
}

type Pos = { lon: number; lat: number };

function samePos(a: Pos | null, b: Pos | null): boolean {
  return a != null && b != null && a.lon === b.lon && a.lat === b.lat;
}

/**
 * Decides which fix the web layer uploads.
 * In the Android app the native service owns the position while the screen is locked,
 * so the web layer must never re-send a position it captured before that.
 */
export class FixUploadGate {
  private native: boolean;
  private current: SessionFixInput | null = null;
  private receivedAt = 0;
  private uploaded: SessionFixInput | null = null;
  private serverPos: Pos | null = null;
  private serverEmpty = false;
  private suspended = false;

  constructor(native: boolean) {
    this.native = native;
  }

  observe(fix: SessionFixInput | null, nowMs: number) {
    if (fix === this.current) return;
    this.current = fix;
    this.receivedAt = nowMs;
  }

  /** Called when the page goes to the background: the captured fix becomes the native service's job. */
  suspend() {
    if (!this.native) return;
    this.suspended = true;
    this.uploaded = this.current;
    this.serverPos = null;
    this.serverEmpty = false;
  }

  resume() {
    this.suspended = false;
  }

  pick(nowMs: number): SessionFixInput | null {
    const fix = this.current;
    if (!fix) return null;
    if (!this.native) return fix;
    if (this.suspended) return null;
    if (fix !== this.uploaded) {
      if (this.serverEmpty || nowMs - this.receivedAt <= NATIVE_FIX_MAX_AGE_MS) return fix;
      // Too old to trust over what the native service may have sent since.
      this.uploaded = fix;
    }
    // Refresh freshness only when the server still holds this very position.
    if (this.serverEmpty) return fix;
    return samePos(fix, this.serverPos) ? fix : null;
  }

  markSent(fix: SessionFixInput | null) {
    if (fix) this.uploaded = fix;
  }

  recordServer(me: Pick<SessionMember, "lon" | "lat"> | undefined) {
    this.serverPos = me && me.lon != null && me.lat != null ? { lon: me.lon, lat: me.lat } : null;
    this.serverEmpty = me != null && this.serverPos == null;
  }
}

/** Tracks whether anyone in the group moved recently. */
export class GroupMotion {
  private last = new Map<string, Pos>();
  private movedAt = Number.NEGATIVE_INFINITY;

  update(
    members: Pick<SessionMember, "id" | "lon" | "lat" | "speed" | "accuracy" | "gpsActive">[],
    nowMs: number,
  ) {
    const seen = new Set<string>();
    for (const m of members) {
      seen.add(m.id);
      if (m.lon == null || m.lat == null || !m.gpsActive) continue;
      const pos = { lon: m.lon, lat: m.lat };
      const prev = this.last.get(m.id) ?? null;
      if (isMovingSample(prev, { ...pos, speed: m.speed, accuracy: m.accuracy })) {
        this.movedAt = nowMs;
        this.last.set(m.id, pos);
      } else if (!prev) {
        this.last.set(m.id, pos);
      }
    }
    for (const id of this.last.keys()) if (!seen.has(id)) this.last.delete(id);
  }

  noteLocalMove(nowMs: number) {
    this.movedAt = nowMs;
  }

  isMoving(nowMs: number): boolean {
    return nowMs - this.movedAt <= MOVING_HOLD_MS;
  }
}
