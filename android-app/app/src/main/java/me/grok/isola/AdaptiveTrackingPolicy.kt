package me.grok.isola

import kotlin.math.abs
import kotlin.math.min

enum class TrackingMode {
    /** Screen visible, SOS active, descending/skiing, or just woke up. */
    FAST,
    /** Background steady climb in a straight line (chairlift / gondola / teleski). */
    LIFT,
    /** Background stationary for >= 45 s (not yet sleeping). */
    STATIONARY,
    /** Background stationary for >= 3 min: GPS off, motion sensor + safety fix. */
    SLEEPING
}

data class TrackingFixSample(
    val elapsedMs: Long,
    val speedMps: Double,
    val moved: Boolean,
    val altitudeM: Double? = null,
    val bearingDeg: Double? = null
)

data class TrackingDecision(
    val mode: TrackingMode,
    val modeChanged: Boolean,
    val gpsIntervalMs: Long?,
    val syncIntervalMs: Long,
    val shouldSyncImmediately: Boolean
)

/**
 * Pure state machine deciding background GPS cadence and sync pacing.
 * Foreground and active SOS always keep 1 s GPS.
 */
class AdaptiveTrackingPolicy(initialElapsedMs: Long = 0L) {

    companion object {
        const val GPS_FAST_MS = 1_000L
        const val GPS_LIFT_MS = 5_000L
        const val GPS_STATIONARY_MS = 10_000L
        const val SLEEP_SAFETY_FIX_MS = 45_000L
        const val SLEEP_SAFETY_TIMEOUT_MS = 12_000L

        const val SYNC_SOS_MS = 2_000L
        const val SYNC_FAST_MS = 5_000L
        const val SYNC_LIFT_MS = 10_000L
        const val SYNC_STATIONARY_MS = 15_000L
        const val SYNC_BACKOFF_CAP_MS = 30_000L

        const val FAST_MIN_HOLD_MS = 35_000L
        const val LIFT_CONFIRM_MS = 20_000L
        const val LIFT_BREAK_FLAT_MS = 10_000L
        const val STATIONARY_AFTER_MS = 45_000L
        const val SLEEP_AFTER_MS = 180_000L
        const val NETWORK_FALLBACK_AFTER_MS = 30_000L

        const val SKI_SPEED_MPS = 3.0
        const val WAKE_SPEED_MPS = 1.5
        const val MOVE_SPEED_MPS = 1.0
        const val LIFT_MIN_SPEED_MPS = 1.2
        const val LIFT_MAX_SPEED_MPS = 7.5
        const val LIFT_MIN_CLIMB_MPS = 0.30
        const val DESCENT_CLIMB_MPS = -0.35
        const val LIFT_MAX_HEADING_DELTA_DEG = 25.0
        const val LIFT_BREAK_HEADING_DELTA_DEG = 40.0
        const val ALT_WINDOW_MS = 4_000L
    }

    var mode: TrackingMode = TrackingMode.FAST
        private set

    var isForeground: Boolean = false
        private set

    var sosActive: Boolean = false
        private set

    var consecutiveFailures: Int = 0
        private set

    private var fastEnteredAtMs: Long = initialElapsedMs
    private var lastMovementAtMs: Long = initialElapsedMs
    private var steadyClimbSinceMs: Long = 0L
    private var liftBreakSinceMs: Long = 0L

    private var altRefMs: Long = 0L
    private var altRefM: Double? = null
    private var lastClimbMps: Double = 0.0
    private var lastBearingDeg: Double? = null

    fun reset(elapsedMs: Long, foreground: Boolean = isForeground, sos: Boolean = sosActive) {
        mode = TrackingMode.FAST
        isForeground = foreground
        sosActive = sos
        consecutiveFailures = 0
        fastEnteredAtMs = elapsedMs
        lastMovementAtMs = elapsedMs
        steadyClimbSinceMs = 0L
        liftBreakSinceMs = 0L
        altRefMs = 0L
        altRefM = null
        lastClimbMps = 0.0
        lastBearingDeg = null
    }

    fun onForegroundChanged(foreground: Boolean, elapsedMs: Long): TrackingDecision {
        val prev = mode
        isForeground = foreground
        if (foreground) {
            mode = TrackingMode.FAST
            fastEnteredAtMs = elapsedMs
            steadyClimbSinceMs = 0L
            liftBreakSinceMs = 0L
            return decision(prev, shouldSyncImmediately = false)
        } else {
            if (mode == TrackingMode.FAST) {
                fastEnteredAtMs = elapsedMs
            }
            return decision(prev, shouldSyncImmediately = true)
        }
    }

    fun onSosChanged(active: Boolean, elapsedMs: Long): TrackingDecision {
        val prev = mode
        val wasActive = sosActive
        sosActive = active
        if (active) {
            mode = TrackingMode.FAST
            fastEnteredAtMs = elapsedMs
            steadyClimbSinceMs = 0L
            liftBreakSinceMs = 0L
            return decision(prev, shouldSyncImmediately = !wasActive || prev != TrackingMode.FAST)
        }
        return decision(prev, shouldSyncImmediately = false)
    }

    fun onMotionSensorTriggered(elapsedMs: Long): TrackingDecision {
        val prev = mode
        lastMovementAtMs = elapsedMs
        if (mode == TrackingMode.SLEEPING || mode == TrackingMode.STATIONARY) {
            mode = TrackingMode.FAST
            fastEnteredAtMs = elapsedMs
            steadyClimbSinceMs = 0L
            liftBreakSinceMs = 0L
            return decision(prev, shouldSyncImmediately = true)
        }
        return decision(prev, shouldSyncImmediately = false)
    }

    fun onSyncResult(success: Boolean) {
        consecutiveFailures = if (success) 0 else min(consecutiveFailures + 1, 10)
    }

    fun onTick(elapsedMs: Long): TrackingDecision {
        val prev = mode
        if (isForeground || sosActive) {
            if (mode != TrackingMode.FAST) {
                mode = TrackingMode.FAST
                fastEnteredAtMs = elapsedMs
            }
            return decision(prev, shouldSyncImmediately = false)
        }
        val stationaryMs = elapsedMs - lastMovementAtMs
        val fastHeldMs = elapsedMs - fastEnteredAtMs
        when (mode) {
            TrackingMode.FAST -> {
                if (fastHeldMs >= FAST_MIN_HOLD_MS) {
                    if (stationaryMs >= SLEEP_AFTER_MS) {
                        mode = TrackingMode.SLEEPING
                    } else if (stationaryMs >= STATIONARY_AFTER_MS) {
                        mode = TrackingMode.STATIONARY
                    }
                }
            }
            TrackingMode.LIFT -> {
                if (stationaryMs >= SLEEP_AFTER_MS) {
                    mode = TrackingMode.SLEEPING
                } else if (stationaryMs >= STATIONARY_AFTER_MS) {
                    mode = TrackingMode.STATIONARY
                }
            }
            TrackingMode.STATIONARY -> {
                if (stationaryMs >= SLEEP_AFTER_MS) {
                    mode = TrackingMode.SLEEPING
                }
            }
            TrackingMode.SLEEPING -> Unit
        }
        val changed = mode != prev
        val syncNow = changed && !(prev == TrackingMode.STATIONARY && mode == TrackingMode.SLEEPING)
        return decision(prev, shouldSyncImmediately = syncNow)
    }

    fun onFix(sample: TrackingFixSample): TrackingDecision {
        val prev = mode
        val now = sample.elapsedMs

        // Altitude climb rate over >= 4 s window to smooth 1 s GPS altitude jitter
        if (sample.altitudeM != null) {
            val refM = altRefM
            if (refM == null) {
                altRefM = sample.altitudeM
                altRefMs = now
            } else {
                val dtMs = now - altRefMs
                if (dtMs >= ALT_WINDOW_MS) {
                    lastClimbMps = (sample.altitudeM - refM) / (dtMs / 1000.0)
                    altRefM = sample.altitudeM
                    altRefMs = now
                }
            }
        }

        // Heading delta when moving
        var headingDelta: Double? = null
        if (sample.bearingDeg != null && sample.speedMps >= MOVE_SPEED_MPS) {
            val prevB = lastBearingDeg
            if (prevB != null) {
                headingDelta = abs(((sample.bearingDeg - prevB + 540.0) % 360.0) - 180.0)
            }
            lastBearingDeg = sample.bearingDeg
        }

        if (sample.moved || sample.speedMps >= MOVE_SPEED_MPS) {
            lastMovementAtMs = now
        }

        val inLiftSpeed = sample.speedMps in LIFT_MIN_SPEED_MPS..LIFT_MAX_SPEED_MPS
        val isClimbing = lastClimbMps >= LIFT_MIN_CLIMB_MPS
        val isStraight = headingDelta == null || headingDelta <= LIFT_MAX_HEADING_DELTA_DEG
        if (inLiftSpeed && isClimbing && isStraight) {
            if (steadyClimbSinceMs == 0L) steadyClimbSinceMs = now
            liftBreakSinceMs = 0L
        } else {
            steadyClimbSinceMs = 0L
        }

        if (isForeground || sosActive) {
            mode = TrackingMode.FAST
            fastEnteredAtMs = now
            return decision(prev, shouldSyncImmediately = false)
        }

        val stationaryMs = now - lastMovementAtMs
        val fastHeldMs = now - fastEnteredAtMs
        val isDescending = lastClimbMps <= DESCENT_CLIMB_MPS && sample.speedMps >= WAKE_SPEED_MPS
        val isFastNonLift =
            sample.speedMps > LIFT_MAX_SPEED_MPS ||
                (sample.speedMps > SKI_SPEED_MPS && !isClimbing)

        when (mode) {
            TrackingMode.SLEEPING, TrackingMode.STATIONARY -> {
                if (sample.moved || sample.speedMps >= WAKE_SPEED_MPS || isDescending) {
                    mode = TrackingMode.FAST
                    fastEnteredAtMs = now
                    steadyClimbSinceMs = 0L
                    liftBreakSinceMs = 0L
                } else if (mode == TrackingMode.STATIONARY && stationaryMs >= SLEEP_AFTER_MS) {
                    mode = TrackingMode.SLEEPING
                }
            }
            TrackingMode.LIFT -> {
                val sharpTurn =
                    headingDelta != null &&
                        headingDelta > LIFT_BREAK_HEADING_DELTA_DEG &&
                        sample.speedMps >= 2.0
                if (isDescending || sample.speedMps > LIFT_MAX_SPEED_MPS || sharpTurn) {
                    mode = TrackingMode.FAST
                    fastEnteredAtMs = now
                    steadyClimbSinceMs = 0L
                    liftBreakSinceMs = 0L
                } else if (stationaryMs >= STATIONARY_AFTER_MS) {
                    mode = TrackingMode.STATIONARY
                    steadyClimbSinceMs = 0L
                    liftBreakSinceMs = 0L
                } else if (!isClimbing && sample.speedMps >= 2.5) {
                    if (liftBreakSinceMs == 0L) {
                        liftBreakSinceMs = now
                    } else if (now - liftBreakSinceMs >= LIFT_BREAK_FLAT_MS) {
                        mode = TrackingMode.FAST
                        fastEnteredAtMs = now
                        steadyClimbSinceMs = 0L
                        liftBreakSinceMs = 0L
                    }
                } else {
                    liftBreakSinceMs = 0L
                }
            }
            TrackingMode.FAST -> {
                if (!isDescending && !isFastNonLift && fastHeldMs >= FAST_MIN_HOLD_MS) {
                    if (stationaryMs >= SLEEP_AFTER_MS) {
                        mode = TrackingMode.SLEEPING
                    } else if (stationaryMs >= STATIONARY_AFTER_MS) {
                        mode = TrackingMode.STATIONARY
                    } else if (steadyClimbSinceMs != 0L && now - steadyClimbSinceMs >= LIFT_CONFIRM_MS) {
                        mode = TrackingMode.LIFT
                    }
                }
            }
        }

        val changed = mode != prev
        val syncNow = changed && !(prev == TrackingMode.STATIONARY && mode == TrackingMode.SLEEPING)
        return decision(prev, shouldSyncImmediately = syncNow)
    }

    fun gpsIntervalMs(): Long? {
        if (isForeground || sosActive) return GPS_FAST_MS
        return when (mode) {
            TrackingMode.FAST -> GPS_FAST_MS
            TrackingMode.LIFT -> GPS_LIFT_MS
            TrackingMode.STATIONARY -> GPS_STATIONARY_MS
            TrackingMode.SLEEPING -> null
        }
    }

    fun baseSyncIntervalMs(): Long {
        if (sosActive) return SYNC_SOS_MS
        return when (mode) {
            TrackingMode.FAST -> SYNC_FAST_MS
            TrackingMode.LIFT -> SYNC_LIFT_MS
            TrackingMode.STATIONARY, TrackingMode.SLEEPING -> SYNC_STATIONARY_MS
        }
    }

    fun effectiveSyncIntervalMs(): Long {
        val base = baseSyncIntervalMs()
        if (consecutiveFailures <= 0) return base
        val mult = 1L shl min(consecutiveFailures, 4)
        return min(SYNC_BACKOFF_CAP_MS, base * mult)
    }

    private fun decision(prev: TrackingMode, shouldSyncImmediately: Boolean): TrackingDecision {
        return TrackingDecision(
            mode = mode,
            modeChanged = mode != prev,
            gpsIntervalMs = gpsIntervalMs(),
            syncIntervalMs = effectiveSyncIntervalMs(),
            shouldSyncImmediately = shouldSyncImmediately
        )
    }
}
