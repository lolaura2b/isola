package me.grok.isola

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorManager
import android.hardware.TriggerEvent
import android.hardware.TriggerEventListener
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.max
import kotlin.math.roundToInt

class IsolaLocationService : Service() {

    companion object {
        const val CHANNEL_ID = "isola_gps_tracking"
        const val ALERT_CHANNEL_ID = "isola_alerts_v1"
        const val NOTIFICATION_ID = 2000
        const val ACTION_START = "me.grok.isola.action.START_TRACKING"
        const val ACTION_STOP = "me.grok.isola.action.STOP_TRACKING"
        const val EXTRA_FROM_NOTIFICATION = "from_notification"
        const val ACTION_REFRESH_NOTIF = "me.grok.isola.action.REFRESH_NOTIF"
        const val ACTION_SESSION_CHANGED = "me.grok.isola.action.SESSION_CHANGED"

        private const val API_SESSIONS_URL = "https://isola.grok.me/api/sessions"
        private const val USER_AGENT = "IsolaPisteAndroid/1.7"
        private const val MAX_PLAUSIBLE_SPEED_MPS = 36.1
        private const val NOTIF_BG_MIN_GAP_MS = 60_000L
        private const val NETWORK_FALLBACK_INTERVAL_MS = 15_000L
        private const val GPS_WATCHDOG_MS = 30_000L
        private val ALERT_VIBRATION_PATTERN = longArrayOf(0L, 250L, 120L, 250L)

        @Volatile
        private var instance: IsolaLocationService? = null

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        var isAppInForeground: Boolean = false

        @Volatile
        var lastLocation: Location? = null
            private set

        @Volatile
        var locationCallback: ((Location) -> Unit)? = null

        @Volatile
        var stateCallback: ((Boolean) -> Unit)? = null

        @Volatile
        var closeAppCallback: (() -> Unit)? = null

        fun onAppForegrounded() {
            isAppInForeground = true
            instance?.handleForegroundChange(true)
        }

        /** Hands the position over to the background sync right away when the app leaves the screen. */
        fun onAppBackgrounded() {
            isAppInForeground = false
            instance?.handleForegroundChange(false)
        }

        fun onSessionChanged(context: Context) {
            if (!isRunning) return
            val intent = Intent(context, IsolaLocationService::class.java).apply {
                action = ACTION_SESSION_CHANGED
            }
            context.startService(intent)
        }

        fun start(context: Context) {
            val intent = Intent(context, IsolaLocationService::class.java).apply {
                action = ACTION_START
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, IsolaLocationService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }

        fun refreshNotification(context: Context) {
            if (!isRunning) return
            val intent = Intent(context, IsolaLocationService::class.java).apply {
                action = ACTION_REFRESH_NOTIF
            }
            context.startService(intent)
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val trackingPolicy = AdaptiveTrackingPolicy()
    private val syncLock = Any()

    private var locationManager: LocationManager? = null
    private var sensorManager: SensorManager? = null
    private var significantMotionSensor: Sensor? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var syncExecutor: ScheduledExecutorService? = null
    private var nextSyncFuture: ScheduledFuture<*>? = null

    private var activeGpsIntervalMs: Long? = null
    private var networkFallbackActive: Boolean = false
    private var motionSensorArmed: Boolean = false
    private var safetyProbeActive: Boolean = false
    private var lastGpsFixMs: Long = 0L
    private var lastGpsFixElapsedMs: Long = 0L

    private var lastNotifSubtitle: String? = null
    private var lastNotifUpdateMs: Long = 0L

    // Indoor GPS speed drift guard state
    @Volatile
    private var lastAcceptedLoc: Location? = null
    @Volatile
    private var lastMovedAtMs: Long = 0L
    @Volatile
    private var lastCleanSpeedMps: Double = 0.0

    // Background alert deduplication state
    private val seenMessageIds = mutableSetOf<String>()
    private val seenPingIds = mutableSetOf<String>()
    private var alertsInitialized: Boolean = false
    private var alertsSessionCode: String? = null
    private val alertNotifCounter = AtomicInteger(3000)

    private val motionTriggerListener = object : TriggerEventListener() {
        override fun onTrigger(event: TriggerEvent?) {
            motionSensorArmed = false
            mainHandler.post {
                if (!isRunning) return@post
                val decision = trackingPolicy.onMotionSensorTriggered(SystemClock.elapsedRealtime())
                applyTrackingDecision(decision)
            }
        }
    }

    private val gpsWatchdogRunnable = object : Runnable {
        override fun run() {
            if (!isRunning) return
            val elapsed = SystemClock.elapsedRealtime()
            val decision = trackingPolicy.onTick(elapsed)
            applyTrackingDecision(decision)

            if (trackingPolicy.mode != TrackingMode.SLEEPING) {
                val gpsMissing =
                    lastGpsFixElapsedMs == 0L ||
                        elapsed - lastGpsFixElapsedMs >= AdaptiveTrackingPolicy.NETWORK_FALLBACK_AFTER_MS
                if (gpsMissing) {
                    enableNetworkFallback()
                }
                mainHandler.postDelayed(this, GPS_WATCHDOG_MS)
            }
        }
    }

    private val safetyProbeTimeoutRunnable = Runnable {
        if (!isRunning || !safetyProbeActive) return@Runnable
        safetyProbeActive = false
        if (trackingPolicy.mode == TrackingMode.SLEEPING) {
            removeGpsUpdates()
            armSignificantMotion()
            scheduleSafetyFix()
        }
    }

    private val safetyFixRunnable = Runnable {
        if (!isRunning || trackingPolicy.mode != TrackingMode.SLEEPING) return@Runnable
        val lm = locationManager ?: return@Runnable
        try {
            if (lm.allProviders.contains(LocationManager.GPS_PROVIDER)) {
                safetyProbeActive = true
                lm.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    AdaptiveTrackingPolicy.GPS_FAST_MS,
                    0f,
                    gpsListener,
                    Looper.getMainLooper()
                )
                activeGpsIntervalMs = AdaptiveTrackingPolicy.GPS_FAST_MS
                mainHandler.removeCallbacks(safetyProbeTimeoutRunnable)
                mainHandler.postDelayed(
                    safetyProbeTimeoutRunnable,
                    AdaptiveTrackingPolicy.SLEEP_SAFETY_TIMEOUT_MS
                )
            } else {
                scheduleSafetyFix()
            }
        } catch (_: SecurityException) {
            safetyProbeActive = false
        } catch (_: IllegalArgumentException) {
            safetyProbeActive = false
        }
    }

    private val gpsListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            lastGpsFixMs = System.currentTimeMillis()
            lastGpsFixElapsedMs = SystemClock.elapsedRealtime()
            disableNetworkFallback()
            if (safetyProbeActive) {
                safetyProbeActive = false
                mainHandler.removeCallbacks(safetyProbeTimeoutRunnable)
            }
            handleNewLocation(location)
        }
        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
    }

    private val networkListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            val now = System.currentTimeMillis()
            // Ignore network fix if we got a real GPS fix within the last 30 seconds
            if (now - lastGpsFixMs < AdaptiveTrackingPolicy.NETWORK_FALLBACK_AFTER_MS) {
                disableNetworkFallback()
                return
            }
            handleNewLocation(location)
        }
        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) {}
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
        createNotificationChannels()
        SosAlarm.createChannel(this)
        locationManager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        sensorManager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        significantMotionSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_SIGNIFICANT_MOTION)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                val fromNotification = intent.getBooleanExtra(EXTRA_FROM_NOTIFICATION, false)
                if (fromNotification) {
                    SessionPrefs.saveStoppedAt(this, System.currentTimeMillis())
                    SessionPrefs.getSession(this)?.let { sendInactiveSyncAsync(it) }
                    mainHandler.post { closeAppCallback?.invoke() }
                }
                stopTrackingAndSelf()
                return START_NOT_STICKY
            }
            ACTION_REFRESH_NOTIF -> {
                if (isRunning) {
                    maybeUpdateNotification(force = true)
                }
                return START_STICKY
            }
            ACTION_SESSION_CHANGED -> {
                if (isRunning) {
                    maybeUpdateNotification(force = true)
                    if (!isAppInForeground) {
                        if (SessionPrefs.getSession(this) != null) {
                            scheduleNextSync(0L)
                        } else {
                            cancelScheduledSync()
                            SosAlarm.clearIfActive(this)
                            val dec = trackingPolicy.onSosChanged(false, SystemClock.elapsedRealtime())
                            applyTrackingDecision(dec)
                        }
                    }
                }
                return START_STICKY
            }
        }

        if (!hasLocationPermission()) {
            stopSelf()
            return START_NOT_STICKY
        }

        val initialSubtitle = buildNotificationSubtitle()
        lastNotifSubtitle = initialSubtitle
        lastNotifUpdateMs = SystemClock.elapsedRealtime()
        val notif = buildNotification(initialSubtitle)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NOTIFICATION_ID, notif)
        }

        if (!isRunning) {
            isRunning = true
            val elapsed = SystemClock.elapsedRealtime()
            trackingPolicy.reset(elapsed, foreground = isAppInForeground, sos = false)
            acquireWakeLock()
            startSyncExecutor()
            startInitialLocationUpdates()
            if (!isAppInForeground && SessionPrefs.getSession(this) != null) {
                scheduleNextSync(0L)
            }
            stateCallback?.invoke(true)
        } else {
            maybeUpdateNotification(force = true)
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        if (instance === this) instance = null
        cleanup()
        super.onDestroy()
    }

    private fun handleForegroundChange(foreground: Boolean) {
        mainHandler.post {
            if (!isRunning) return@post
            val decision = trackingPolicy.onForegroundChanged(foreground, SystemClock.elapsedRealtime())
            applyTrackingDecision(decision)
            if (foreground) {
                cancelScheduledSync()
            } else if (SessionPrefs.getSession(this) != null) {
                scheduleNextSync(0L)
            }
        }
    }

    private fun stopTrackingAndSelf() {
        cleanup()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    private fun cleanup() {
        isRunning = false
        SosAlarm.clear(this)
        mainHandler.removeCallbacks(gpsWatchdogRunnable)
        mainHandler.removeCallbacks(safetyFixRunnable)
        mainHandler.removeCallbacks(safetyProbeTimeoutRunnable)
        safetyProbeActive = false
        disarmSignificantMotion()
        removeGpsUpdates()
        disableNetworkFallback()
        cancelScheduledSync()

        try {
            syncExecutor?.shutdownNow()
            syncExecutor = null
        } catch (_: Exception) {}

        try {
            wakeLock?.let {
                if (it.isHeld) it.release()
            }
            wakeLock = null
        } catch (_: Exception) {}

        seenMessageIds.clear()
        seenPingIds.clear()
        alertsInitialized = false
        alertsSessionCode = null
        lastNotifSubtitle = null
        lastNotifUpdateMs = 0L

        stateCallback?.invoke(false)
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun acquireWakeLock() {
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "isola:gps_bg_lock").apply {
                setReferenceCounted(false)
                acquire()
            }
        } catch (_: Exception) {}
    }

    private fun startSyncExecutor() {
        synchronized(syncLock) {
            nextSyncFuture?.cancel(false)
            nextSyncFuture = null
            syncExecutor?.shutdownNow()
            syncExecutor = Executors.newSingleThreadScheduledExecutor()
        }
    }

    private fun startInitialLocationUpdates() {
        val lm = locationManager ?: return
        applyGpsInterval(AdaptiveTrackingPolicy.GPS_FAST_MS)
        try {
            if (lm.allProviders.contains(LocationManager.GPS_PROVIDER)) {
                lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)?.let { loc ->
                    if (System.currentTimeMillis() - loc.time < 60_000L) {
                        lastGpsFixMs = loc.time
                        lastGpsFixElapsedMs = SystemClock.elapsedRealtime()
                        handleNewLocation(loc)
                    }
                }
            }
        } catch (_: SecurityException) {
        } catch (_: IllegalArgumentException) {}

        // Only read last known network location as an initial seed if GPS had none; do not register permanent network updates
        if (lastLocation == null) {
            try {
                if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                    lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)?.let { loc ->
                        if (System.currentTimeMillis() - loc.time < 120_000L) {
                            handleNewLocation(loc)
                        }
                    }
                }
            } catch (_: SecurityException) {}
        }

        mainHandler.removeCallbacks(gpsWatchdogRunnable)
        mainHandler.postDelayed(gpsWatchdogRunnable, GPS_WATCHDOG_MS)
    }

    private fun applyGpsInterval(intervalMs: Long) {
        if (activeGpsIntervalMs == intervalMs && !safetyProbeActive) return
        val lm = locationManager ?: return
        try {
            lm.removeUpdates(gpsListener)
        } catch (_: Exception) {}
        try {
            if (lm.allProviders.contains(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    intervalMs,
                    0f,
                    gpsListener,
                    Looper.getMainLooper()
                )
                activeGpsIntervalMs = intervalMs
            } else {
                activeGpsIntervalMs = null
            }
        } catch (_: SecurityException) {
            activeGpsIntervalMs = null
        } catch (_: IllegalArgumentException) {
            activeGpsIntervalMs = null
        }
    }

    private fun removeGpsUpdates() {
        try {
            locationManager?.removeUpdates(gpsListener)
        } catch (_: Exception) {}
        activeGpsIntervalMs = null
    }

    private fun enableNetworkFallback() {
        if (networkFallbackActive || trackingPolicy.mode == TrackingMode.SLEEPING) return
        val lm = locationManager ?: return
        try {
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    NETWORK_FALLBACK_INTERVAL_MS,
                    15f,
                    networkListener,
                    Looper.getMainLooper()
                )
                networkFallbackActive = true
            }
        } catch (_: SecurityException) {
        } catch (_: IllegalArgumentException) {}
    }

    private fun disableNetworkFallback() {
        if (!networkFallbackActive) return
        try {
            locationManager?.removeUpdates(networkListener)
        } catch (_: Exception) {}
        networkFallbackActive = false
    }

    private fun armSignificantMotion() {
        if (motionSensorArmed) return
        val sensor = significantMotionSensor ?: return
        try {
            motionSensorArmed = sensorManager?.requestTriggerSensor(motionTriggerListener, sensor) == true
        } catch (_: Exception) {
            motionSensorArmed = false
        }
    }

    private fun disarmSignificantMotion() {
        if (!motionSensorArmed) return
        val sensor = significantMotionSensor ?: return
        try {
            sensorManager?.cancelTriggerSensor(motionTriggerListener, sensor)
        } catch (_: Exception) {}
        motionSensorArmed = false
    }

    private fun scheduleSafetyFix() {
        mainHandler.removeCallbacks(safetyFixRunnable)
        mainHandler.postDelayed(safetyFixRunnable, AdaptiveTrackingPolicy.SLEEP_SAFETY_FIX_MS)
    }

    private fun applyTrackingDecision(decision: TrackingDecision) {
        val targetGps = decision.gpsIntervalMs
        if (targetGps == null) {
            // SLEEPING: turn off continuous GPS, rely on significant motion + 45 s safety fix
            mainHandler.removeCallbacks(gpsWatchdogRunnable)
            mainHandler.removeCallbacks(safetyProbeTimeoutRunnable)
            safetyProbeActive = false
            removeGpsUpdates()
            disableNetworkFallback()
            armSignificantMotion()
            scheduleSafetyFix()
        } else {
            mainHandler.removeCallbacks(safetyFixRunnable)
            mainHandler.removeCallbacks(safetyProbeTimeoutRunnable)
            safetyProbeActive = false
            disarmSignificantMotion()
            applyGpsInterval(targetGps)
            if (decision.modeChanged) {
                mainHandler.removeCallbacks(gpsWatchdogRunnable)
                mainHandler.postDelayed(gpsWatchdogRunnable, GPS_WATCHDOG_MS)
            }
        }

        if (decision.shouldSyncImmediately && !isAppInForeground && SessionPrefs.getSession(this) != null) {
            scheduleNextSync(0L)
        }
    }

    private fun handleNewLocation(location: Location) {
        val now = System.currentTimeMillis()
        val elapsed = SystemClock.elapsedRealtime()
        val prev = lastAcceptedLoc
        val accMeters = if (location.hasAccuracy()) location.accuracy.toDouble() else 20.0
        val moveThreshold = max(8.0, accMeters * 0.6)

        var isTeleportSpike = false
        var moved = false
        if (prev == null) {
            lastAcceptedLoc = location
            // Don't mark as moving just from an initial fix
        } else {
            val dtSec = max(0.001, (location.elapsedRealtimeNanos - prev.elapsedRealtimeNanos) / 1e9)
            val dist = prev.distanceTo(location).toDouble()
            val impliedSpeed = dist / dtSec
            if (dtSec >= 0.8 && impliedSpeed > MAX_PLAUSIBLE_SPEED_MPS) {
                // Reject impossible teleport spike (> 130 km/h)
                isTeleportSpike = true
            } else if (dtSec >= 0.8 && dist > moveThreshold) {
                lastAcceptedLoc = location
                lastMovedAtMs = now
                moved = true
            }
        }

        // Only trust speed on high-accuracy GPS provider fixes (<= 25m); clamp < 0.8 m/s or > 130 km/h to 0
        val trustedSpeed = if (
            !isTeleportSpike &&
            location.provider == LocationManager.GPS_PROVIDER &&
            location.hasSpeed() &&
            location.hasAccuracy() &&
            location.accuracy <= 25f
        ) {
            val s = location.speed.toDouble()
            if (s < 0.8 || s > MAX_PLAUSIBLE_SPEED_MPS) 0.0 else s
        } else {
            0.0
        }
        lastCleanSpeedMps = trustedSpeed

        lastLocation = location
        if (!isTeleportSpike) FixLog.append(this, location)
        locationCallback?.invoke(location)

        if (!isTeleportSpike) {
            val sample = TrackingFixSample(
                elapsedMs = elapsed,
                speedMps = trustedSpeed,
                moved = moved,
                altitudeM = if (location.hasAltitude()) location.altitude else null,
                bearingDeg = if (location.hasBearing() && trustedSpeed >= 1.0) location.bearing.toDouble() else null
            )
            val decision = trackingPolicy.onFix(sample)
            applyTrackingDecision(decision)
        }

        maybeUpdateNotification(force = false)
    }

    private fun cancelScheduledSync() {
        synchronized(syncLock) {
            nextSyncFuture?.cancel(false)
            nextSyncFuture = null
        }
    }

    private fun scheduleNextSync(delayMs: Long) {
        synchronized(syncLock) {
            val exec = syncExecutor ?: return
            if (!isRunning || isAppInForeground) return
            if (SessionPrefs.getSession(this) == null) return
            nextSyncFuture?.cancel(false)
            try {
                nextSyncFuture = exec.schedule(
                    { runBackgroundSync() },
                    max(0L, delayMs),
                    TimeUnit.MILLISECONDS
                )
            } catch (_: Exception) {
                nextSyncFuture = null
            }
        }
    }

    private fun runBackgroundSync() {
        if (!isRunning || isAppInForeground) return
        val session = SessionPrefs.getSession(this)
        if (session == null) {
            SosAlarm.clearIfActive(this)
            return
        }
        val outcome = syncActiveSessionToServer(session)
        if (outcome == SyncOutcome.SESSION_INVALID) {
            return
        }
        trackingPolicy.onSyncResult(outcome == SyncOutcome.OK)
        if (isRunning && !isAppInForeground && SessionPrefs.getSession(this) != null) {
            scheduleNextSync(trackingPolicy.effectiveSyncIntervalMs())
        }
    }

    private fun sendInactiveSyncAsync(session: StoredSession) {
        val thread = Thread {
            var conn: HttpURLConnection? = null
            try {
                val payload = JSONObject().apply {
                    put("action", "sync")
                    put("code", session.code)
                    put("memberId", session.memberId)
                    put("token", session.token)
                    put("gpsActive", false)
                    put("fix", JSONObject.NULL)
                }
                conn = (URL(API_SESSIONS_URL).openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 1500
                    readTimeout = 1500
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    setRequestProperty("User-Agent", USER_AGENT)
                }
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                    writer.write(payload.toString())
                    writer.flush()
                }
                conn.responseCode
            } catch (_: Exception) {
                // best-effort when offline
            } finally {
                conn?.disconnect()
            }
        }
        thread.isDaemon = true
        thread.start()
    }

    private enum class SyncOutcome { OK, FAILED, SESSION_INVALID }

    private fun syncActiveSessionToServer(session: StoredSession): SyncOutcome {
        val loc = lastLocation
        val now = System.currentTimeMillis()

        // If stationary (no real movement in > 12s), explicitly send speed = 0.0
        val effectiveSpeed = if (now - lastMovedAtMs > 12_000L) 0.0 else lastCleanSpeedMps

        val payload = JSONObject().apply {
            put("action", "sync")
            put("code", session.code)
            put("memberId", session.memberId)
            put("token", session.token)
            put("gpsActive", true)
            if (loc != null) {
                val fix = JSONObject().apply {
                    put("lon", loc.longitude)
                    put("lat", loc.latitude)
                    put("speed", effectiveSpeed)
                    if (loc.hasBearing() && effectiveSpeed > 0.0) {
                        put("heading", loc.bearing.toDouble())
                    } else {
                        put("heading", JSONObject.NULL)
                    }
                    if (loc.hasAccuracy()) {
                        put("accuracy", loc.accuracy.toDouble())
                    } else {
                        put("accuracy", JSONObject.NULL)
                    }
                    put("segName", JSONObject.NULL)
                    put("segKind", JSONObject.NULL)
                }
                put("fix", fix)
            } else {
                put("fix", JSONObject.NULL)
            }
        }

        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(API_SESSIONS_URL).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 4000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("User-Agent", USER_AGENT)
            }
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }
            val code = conn.responseCode
            if (code == 200) {
                val body = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8)).use { it.readText() }
                if (body.isNotBlank()) {
                    processSyncAlerts(session, JSONObject(body))
                }
                SyncOutcome.OK
            } else if (code == 401 || code == 404 || code == 410) {
                try { conn.errorStream?.close() } catch (_: Exception) {}
                SessionPrefs.clearSession(this)
                SosAlarm.clear(this)
                seenMessageIds.clear()
                seenPingIds.clear()
                alertsInitialized = false
                alertsSessionCode = null
                mainHandler.post {
                    if (!isRunning) return@post
                    val dec = trackingPolicy.onSosChanged(false, SystemClock.elapsedRealtime())
                    applyTrackingDecision(dec)
                    maybeUpdateNotification(force = true)
                }
                SyncOutcome.SESSION_INVALID
            } else {
                try { conn.errorStream?.close() } catch (_: Exception) {}
                SyncOutcome.FAILED
            }
        } catch (_: Exception) {
            // Network unavailable on slope — retry automatically with backoff
            conn?.disconnect()
            SyncOutcome.FAILED
        }
    }

    private fun hasAnyActiveSos(pings: JSONArray?): Boolean {
        if (pings == null) return false
        for (i in 0 until pings.length()) {
            val p = pings.optJSONObject(i) ?: continue
            if (SosAlarm.isSos(p)) return true
        }
        return false
    }

    private fun processSyncAlerts(session: StoredSession, data: JSONObject) {
        if (alertsSessionCode != session.code) {
            seenMessageIds.clear()
            seenPingIds.clear()
            alertsInitialized = false
            alertsSessionCode = session.code
        }

        val memberNames = mutableMapOf<String, String>()
        val membersArr = data.optJSONArray("members")
        if (membersArr != null) {
            for (i in 0 until membersArr.length()) {
                val m = membersArr.optJSONObject(i) ?: continue
                val id = m.optString("id", "")
                val name = m.optString("name", "")
                if (id.isNotEmpty() && name.isNotEmpty()) {
                    memberNames[id] = name
                }
            }
        }

        val messagesArr = data.optJSONArray("messages")
        val pingsArr = data.optJSONArray("pings")
        SosAlarm.onSync(this, session.memberId, pingsArr, memberNames)

        val anySos = hasAnyActiveSos(pingsArr)
        if (anySos != trackingPolicy.sosActive) {
            mainHandler.post {
                if (!isRunning) return@post
                val decision = trackingPolicy.onSosChanged(anySos, SystemClock.elapsedRealtime())
                applyTrackingDecision(decision)
            }
        }

        if (!alertsInitialized) {
            // First sync after service start or session change: seed seen IDs without spamming old history
            if (messagesArr != null) {
                for (i in 0 until messagesArr.length()) {
                    val id = messagesArr.optJSONObject(i)?.optString("id", "") ?: ""
                    if (id.isNotEmpty()) seenMessageIds.add(id)
                }
            }
            if (pingsArr != null) {
                for (i in 0 until pingsArr.length()) {
                    val id = pingsArr.optJSONObject(i)?.optString("id", "") ?: ""
                    if (id.isNotEmpty()) seenPingIds.add(id)
                }
            }
            alertsInitialized = true
            return
        }

        if (messagesArr != null) {
            for (i in 0 until messagesArr.length()) {
                val msg = messagesArr.optJSONObject(i) ?: continue
                val id = msg.optString("id", "")
                if (id.isEmpty() || !seenMessageIds.add(id)) continue

                val senderId = msg.optString("memberId", "")
                if (senderId == session.memberId) continue

                val senderName = memberNames[senderId]
                    ?: msg.optString("memberName", "Skieur")
                val body = msg.optString("body", "").trim()
                if (body.isEmpty()) continue

                val recipientId = if (msg.isNull("recipientId")) "" else msg.optString("recipientId", "")
                if (recipientId == session.memberId) {
                    fireAlertNotification("💬 $senderName (privé)", body)
                } else if (recipientId.isEmpty()) {
                    fireAlertNotification("💬 $senderName · Groupe", body)
                }
            }
        }

        if (pingsArr != null) {
            for (i in 0 until pingsArr.length()) {
                val ping = pingsArr.optJSONObject(i) ?: continue
                val id = ping.optString("id", "")
                if (id.isEmpty() || !seenPingIds.add(id)) continue

                val senderId = ping.optString("memberId", "")
                if (senderId == session.memberId) continue
                if (SosAlarm.isSos(ping)) continue

                val senderName = memberNames[senderId]
                    ?: ping.optString("memberName", "Skieur")
                val label = ping.optString("label", "Rejoins-moi ici").trim()
                fireAlertNotification("📍 $senderName", label)
            }
        }
    }

    private fun fireAlertNotification(title: String, text: String) {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val notifId = alertNotifCounter.incrementAndGet()
        val openPending = PendingIntent.getActivity(
            this,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val alertNotif = NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_isola)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setVibrate(ALERT_VIBRATION_PATTERN)
            .setAutoCancel(true)
            .setContentIntent(openPending)
            .build()

        manager.notify(notifId, alertNotif)
    }

    private fun createNotificationChannels() {
        val manager = getSystemService(NotificationManager::class.java) ?: return

        val gpsChannel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.notif_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.notif_channel_desc)
            setShowBadge(false)
            enableLights(false)
            enableVibration(false)
            setSound(null, null)
        }
        manager.createNotificationChannel(gpsChannel)

        val alertSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val audioAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        val alertChannel = NotificationChannel(
            ALERT_CHANNEL_ID,
            "Messages et pings Isola",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Bip et vibration à la réception d'un message privé, d'un message de groupe ou d'un ping"
            setShowBadge(true)
            enableLights(true)
            enableVibration(true)
            vibrationPattern = ALERT_VIBRATION_PATTERN
            setSound(alertSoundUri, audioAttrs)
        }
        manager.createNotificationChannel(alertChannel)
    }

    private fun buildNotificationSubtitle(): String {
        val session = SessionPrefs.getSession(this)
        val loc = lastLocation
        return buildString {
            if (session != null) {
                append("Session ")
                append(session.code)
                append(" · Suivi actif")
            } else {
                append(getString(R.string.notif_text_default))
            }
            if (loc != null && loc.hasAltitude() && loc.altitude > 500) {
                append(" · ")
                append(loc.altitude.roundToInt())
                append(" m")
            }
        }
    }

    private fun buildNotification(subtitle: String = buildNotificationSubtitle()): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = Intent(this, IsolaLocationService::class.java).apply {
            action = ACTION_STOP
            putExtra(EXTRA_FROM_NOTIFICATION, true)
        }
        val stopPending = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_isola)
            .setContentTitle(getString(R.string.notif_title))
            .setContentText(subtitle)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openPending)
            .addAction(0, getString(R.string.notif_action_stop), stopPending)
            .build()
    }

    private fun maybeUpdateNotification(force: Boolean) {
        val subtitle = buildNotificationSubtitle()
        val elapsed = SystemClock.elapsedRealtime()
        if (!force && subtitle == lastNotifSubtitle) return
        if (!force && !isAppInForeground && lastNotifUpdateMs > 0L && elapsed - lastNotifUpdateMs < NOTIF_BG_MIN_GAP_MS) {
            return
        }
        lastNotifSubtitle = subtitle
        lastNotifUpdateMs = elapsed
        val manager = getSystemService(NotificationManager::class.java) ?: return
        manager.notify(NOTIFICATION_ID, buildNotification(subtitle))
    }
}
