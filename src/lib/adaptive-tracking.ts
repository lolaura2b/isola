/**
 * Mirror of android-app/.../AdaptiveTrackingPolicy.kt for unit testing and
 * 1 Hz ski-day replay verification against outings.ts.
 */

export type TrackingMode = "FAST" | "LIFT" | "STATIONARY" | "SLEEPING";

export interface TrackingFixSample {
  elapsedMs: number;
  speedMps: number;
  moved: boolean;
  altitudeM?: number | null;
  bearingDeg?: number | null;
}

export interface TrackingDecision {
  mode: TrackingMode;
  modeChanged: boolean;
  gpsIntervalMs: number | null;
  syncIntervalMs: number;
  shouldSyncImmediately: boolean;
}

export const TRACKING_CONSTANTS = {
  GPS_FAST_MS: 1_000,
  GPS_LIFT_MS: 5_000,
  GPS_STATIONARY_MS: 10_000,
  SLEEP_SAFETY_FIX_MS: 45_000,
  SLEEP_SAFETY_TIMEOUT_MS: 12_000,

  SYNC_SOS_MS: 2_000,
  SYNC_FAST_MS: 5_000,
  SYNC_LIFT_MS: 10_000,
  SYNC_STATIONARY_MS: 15_000,
  SYNC_BACKOFF_CAP_MS: 30_000,

  FAST_MIN_HOLD_MS: 35_000,
  LIFT_CONFIRM_MS: 20_000,
  LIFT_BREAK_FLAT_MS: 10_000,
  STATIONARY_AFTER_MS: 45_000,
  SLEEP_AFTER_MS: 180_000,
  NETWORK_FALLBACK_AFTER_MS: 30_000,

  SKI_SPEED_MPS: 3.0,
  WAKE_SPEED_MPS: 1.5,
  MOVE_SPEED_MPS: 1.0,
  LIFT_MIN_SPEED_MPS: 1.2,
  LIFT_MAX_SPEED_MPS: 7.5,
  LIFT_MIN_CLIMB_MPS: 0.3,
  DESCENT_CLIMB_MPS: -0.35,
  LIFT_MAX_HEADING_DELTA_DEG: 25.0,
  LIFT_BREAK_HEADING_DELTA_DEG: 40.0,
  ALT_WINDOW_MS: 4_000,
} as const;

export class AdaptiveTrackingPolicy {
  mode: TrackingMode = "FAST";
  isForeground = false;
  sosActive = false;
  consecutiveFailures = 0;

  private fastEnteredAtMs: number;
  private lastMovementAtMs: number;
  private steadyClimbSinceMs = 0;
  private liftBreakSinceMs = 0;
  private altRefMs = 0;
  private altRefM: number | null = null;
  private lastClimbMps = 0;
  private lastBearingDeg: number | null = null;

  constructor(initialElapsedMs = 0) {
    this.fastEnteredAtMs = initialElapsedMs;
    this.lastMovementAtMs = initialElapsedMs;
  }

  onForegroundChanged(foreground: boolean, elapsedMs: number): TrackingDecision {
    const prev = this.mode;
    this.isForeground = foreground;
    if (foreground) {
      this.mode = "FAST";
      this.fastEnteredAtMs = elapsedMs;
      this.steadyClimbSinceMs = 0;
      this.liftBreakSinceMs = 0;
      return this.decision(prev, false);
    }
    if (this.mode === "FAST") {
      this.fastEnteredAtMs = elapsedMs;
    }
    return this.decision(prev, true);
  }

  onSosChanged(active: boolean, elapsedMs: number): TrackingDecision {
    const prev = this.mode;
    const wasActive = this.sosActive;
    this.sosActive = active;
    if (active) {
      this.mode = "FAST";
      this.fastEnteredAtMs = elapsedMs;
      this.steadyClimbSinceMs = 0;
      this.liftBreakSinceMs = 0;
      return this.decision(prev, !wasActive || prev !== "FAST");
    }
    return this.decision(prev, false);
  }

  onMotionSensorTriggered(elapsedMs: number): TrackingDecision {
    const prev = this.mode;
    this.lastMovementAtMs = elapsedMs;
    if (this.mode === "SLEEPING" || this.mode === "STATIONARY") {
      this.mode = "FAST";
      this.fastEnteredAtMs = elapsedMs;
      this.steadyClimbSinceMs = 0;
      this.liftBreakSinceMs = 0;
      return this.decision(prev, true);
    }
    return this.decision(prev, false);
  }

  onSyncResult(success: boolean): void {
    this.consecutiveFailures = success ? 0 : Math.min(this.consecutiveFailures + 1, 10);
  }

  onTick(elapsedMs: number): TrackingDecision {
    const prev = this.mode;
    if (this.isForeground || this.sosActive) {
      if (this.mode !== "FAST") {
        this.mode = "FAST";
        this.fastEnteredAtMs = elapsedMs;
      }
      return this.decision(prev, false);
    }
    const stationaryMs = elapsedMs - this.lastMovementAtMs;
    const fastHeldMs = elapsedMs - this.fastEnteredAtMs;
    if (this.mode === "FAST") {
      if (fastHeldMs >= TRACKING_CONSTANTS.FAST_MIN_HOLD_MS) {
        if (stationaryMs >= TRACKING_CONSTANTS.SLEEP_AFTER_MS) this.mode = "SLEEPING";
        else if (stationaryMs >= TRACKING_CONSTANTS.STATIONARY_AFTER_MS) this.mode = "STATIONARY";
      }
    } else if (this.mode === "LIFT") {
      if (stationaryMs >= TRACKING_CONSTANTS.SLEEP_AFTER_MS) this.mode = "SLEEPING";
      else if (stationaryMs >= TRACKING_CONSTANTS.STATIONARY_AFTER_MS) this.mode = "STATIONARY";
    } else if (this.mode === "STATIONARY") {
      if (stationaryMs >= TRACKING_CONSTANTS.SLEEP_AFTER_MS) this.mode = "SLEEPING";
    }
    const changed = this.mode !== prev;
    const syncNow = changed && !(prev === "STATIONARY" && this.mode === "SLEEPING");
    return this.decision(prev, syncNow);
  }

  onFix(sample: TrackingFixSample): TrackingDecision {
    const prev = this.mode;
    const now = sample.elapsedMs;

    if (sample.altitudeM != null) {
      if (this.altRefM == null) {
        this.altRefM = sample.altitudeM;
        this.altRefMs = now;
      } else {
        const dtMs = now - this.altRefMs;
        if (dtMs >= TRACKING_CONSTANTS.ALT_WINDOW_MS) {
          this.lastClimbMps = (sample.altitudeM - this.altRefM) / (dtMs / 1000);
          this.altRefM = sample.altitudeM;
          this.altRefMs = now;
        }
      }
    }

    let headingDelta: number | null = null;
    if (sample.bearingDeg != null && sample.speedMps >= TRACKING_CONSTANTS.MOVE_SPEED_MPS) {
      if (this.lastBearingDeg != null) {
        headingDelta = Math.abs((((sample.bearingDeg - this.lastBearingDeg + 540) % 360) + 360) % 360 - 180);
      }
      this.lastBearingDeg = sample.bearingDeg;
    }

    if (sample.moved || sample.speedMps >= TRACKING_CONSTANTS.MOVE_SPEED_MPS) {
      this.lastMovementAtMs = now;
    }

    const inLiftSpeed =
      sample.speedMps >= TRACKING_CONSTANTS.LIFT_MIN_SPEED_MPS &&
      sample.speedMps <= TRACKING_CONSTANTS.LIFT_MAX_SPEED_MPS;
    const isClimbing = this.lastClimbMps >= TRACKING_CONSTANTS.LIFT_MIN_CLIMB_MPS;
    const isStraight = headingDelta == null || headingDelta <= TRACKING_CONSTANTS.LIFT_MAX_HEADING_DELTA_DEG;

    if (inLiftSpeed && isClimbing && isStraight) {
      if (this.steadyClimbSinceMs === 0) this.steadyClimbSinceMs = now;
      this.liftBreakSinceMs = 0;
    } else {
      this.steadyClimbSinceMs = 0;
    }

    if (this.isForeground || this.sosActive) {
      this.mode = "FAST";
      this.fastEnteredAtMs = now;
      return this.decision(prev, false);
    }

    const stationaryMs = now - this.lastMovementAtMs;
    const fastHeldMs = now - this.fastEnteredAtMs;
    const isDescending =
      this.lastClimbMps <= TRACKING_CONSTANTS.DESCENT_CLIMB_MPS &&
      sample.speedMps >= TRACKING_CONSTANTS.WAKE_SPEED_MPS;
    const isFastNonLift =
      sample.speedMps > TRACKING_CONSTANTS.LIFT_MAX_SPEED_MPS ||
      (sample.speedMps > TRACKING_CONSTANTS.SKI_SPEED_MPS && !isClimbing);

    if (this.mode === "SLEEPING" || this.mode === "STATIONARY") {
      if (sample.moved || sample.speedMps >= TRACKING_CONSTANTS.WAKE_SPEED_MPS || isDescending) {
        this.mode = "FAST";
        this.fastEnteredAtMs = now;
        this.steadyClimbSinceMs = 0;
        this.liftBreakSinceMs = 0;
      } else if (this.mode === "STATIONARY" && stationaryMs >= TRACKING_CONSTANTS.SLEEP_AFTER_MS) {
        this.mode = "SLEEPING";
      }
    } else if (this.mode === "LIFT") {
      const sharpTurn =
        headingDelta != null &&
        headingDelta > TRACKING_CONSTANTS.LIFT_BREAK_HEADING_DELTA_DEG &&
        sample.speedMps >= 2.0;
      if (isDescending || sample.speedMps > TRACKING_CONSTANTS.LIFT_MAX_SPEED_MPS || sharpTurn) {
        this.mode = "FAST";
        this.fastEnteredAtMs = now;
        this.steadyClimbSinceMs = 0;
        this.liftBreakSinceMs = 0;
      } else if (stationaryMs >= TRACKING_CONSTANTS.STATIONARY_AFTER_MS) {
        this.mode = "STATIONARY";
        this.steadyClimbSinceMs = 0;
        this.liftBreakSinceMs = 0;
      } else if (!isClimbing && sample.speedMps >= 2.5) {
        if (this.liftBreakSinceMs === 0) this.liftBreakSinceMs = now;
        else if (now - this.liftBreakSinceMs >= TRACKING_CONSTANTS.LIFT_BREAK_FLAT_MS) {
          this.mode = "FAST";
          this.fastEnteredAtMs = now;
          this.steadyClimbSinceMs = 0;
          this.liftBreakSinceMs = 0;
        }
      } else {
        this.liftBreakSinceMs = 0;
      }
    } else if (this.mode === "FAST") {
      if (!isDescending && !isFastNonLift && fastHeldMs >= TRACKING_CONSTANTS.FAST_MIN_HOLD_MS) {
        if (stationaryMs >= TRACKING_CONSTANTS.SLEEP_AFTER_MS) {
          this.mode = "SLEEPING";
        } else if (stationaryMs >= TRACKING_CONSTANTS.STATIONARY_AFTER_MS) {
          this.mode = "STATIONARY";
        } else if (
          this.steadyClimbSinceMs !== 0 &&
          now - this.steadyClimbSinceMs >= TRACKING_CONSTANTS.LIFT_CONFIRM_MS
        ) {
          this.mode = "LIFT";
        }
      }
    }

    const changed = this.mode !== prev;
    const syncNow = changed && !(prev === "STATIONARY" && this.mode === "SLEEPING");
    return this.decision(prev, syncNow);
  }

  gpsIntervalMs(): number | null {
    if (this.isForeground || this.sosActive) return TRACKING_CONSTANTS.GPS_FAST_MS;
    switch (this.mode) {
      case "FAST":
        return TRACKING_CONSTANTS.GPS_FAST_MS;
      case "LIFT":
        return TRACKING_CONSTANTS.GPS_LIFT_MS;
      case "STATIONARY":
        return TRACKING_CONSTANTS.GPS_STATIONARY_MS;
      case "SLEEPING":
        return null;
    }
  }

  baseSyncIntervalMs(): number {
    if (this.sosActive) return TRACKING_CONSTANTS.SYNC_SOS_MS;
    switch (this.mode) {
      case "FAST":
        return TRACKING_CONSTANTS.SYNC_FAST_MS;
      case "LIFT":
        return TRACKING_CONSTANTS.SYNC_LIFT_MS;
      case "STATIONARY":
      case "SLEEPING":
        return TRACKING_CONSTANTS.SYNC_STATIONARY_MS;
    }
  }

  effectiveSyncIntervalMs(): number {
    const base = this.baseSyncIntervalMs();
    if (this.consecutiveFailures <= 0) return base;
    const mult = 1 << Math.min(this.consecutiveFailures, 4);
    return Math.min(TRACKING_CONSTANTS.SYNC_BACKOFF_CAP_MS, base * mult);
  }

  private decision(prev: TrackingMode, shouldSyncImmediately: boolean): TrackingDecision {
    return {
      mode: this.mode,
      modeChanged: this.mode !== prev,
      gpsIntervalMs: this.gpsIntervalMs(),
      syncIntervalMs: this.effectiveSyncIntervalMs(),
      shouldSyncImmediately,
    };
  }
}
