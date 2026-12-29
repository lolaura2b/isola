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
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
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
        const val ACTION_REFRESH_NOTIF = "me.grok.isola.action.REFRESH_NOTIF"

        private const val API_SESSIONS_URL = "https://isola.grok.me/api/sessions"
        private const val MAX_PLAUSIBLE_SPEED_MPS = 36.1
        private const val GPS_INTERVAL_MS = 1000L
        private const val MOVING_SYNC_GAP_MS = 1200L
        private const val IDLE_SYNC_GAP_MS = 5000L
        private const val MOVING_HOLD_MS = 20_000L

        @Volatile
        private var instance: IsolaLocationService? = null

        /** Hands the position over to the background sync right away when the app leaves the screen. */
        fun onAppBackgrounded() {
            instance?.requestSync(0L)
        }
        private val ALERT_VIBRATION_PATTERN = longArrayOf(0L, 250L, 120L, 250L)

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

    private var locationManager: LocationManager? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var syncExecutor: ScheduledExecutorService? = null
    private var lastGpsFixMs: Long = 0L
    private val syncQueued = AtomicBoolean(false)
    private val trailingQueued = AtomicBoolean(false)
    @Volatile
    private var lastSyncStartMs: Long = 0L
    @Volatile
    private var lastUploadedFixTime: Long = 0L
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

    private val gpsListener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
            lastGpsFixMs = System.currentTimeMillis()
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
            // Ignore network fix if we got a real GPS fix within the last 15 seconds
            if (now - lastGpsFixMs < 15_000L) return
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
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopTrackingAndSelf()
                return START_NOT_STICKY
            }
            ACTION_REFRESH_NOTIF -> {
                if (isRunning) {
                    updateNotification()
                }
                return START_STICKY
            }
        }

        if (!hasLocationPermission()) {
            stopSelf()
            return START_NOT_STICKY
        }

        val notif = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } else {
            startForeground(NOTIFICATION_ID, notif)
        }

        if (!isRunning) {
            isRunning = true
            acquireWakeLock()
            startLocationUpdates()
            startBackgroundSyncLoop()
            stateCallback?.invoke(true)
        } else {
            updateNotification()
        }

        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        if (instance === this) instance = null
        cleanup()
        super.onDestroy()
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
        try {
            locationManager?.removeUpdates(gpsListener)
            locationManager?.removeUpdates(networkListener)
        } catch (_: Exception) {}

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

    private fun startLocationUpdates() {
        val lm = locationManager ?: return
        try {
            if (lm.allProviders.contains(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    GPS_INTERVAL_MS,
                    0f,
                    gpsListener,
                    Looper.getMainLooper()
                )
                lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)?.let { loc ->
                    if (System.currentTimeMillis() - loc.time < 60_000L) {
                        lastGpsFixMs = loc.time
                        handleNewLocation(loc)
                    }
                }
            }
        } catch (_: SecurityException) {
        } catch (_: IllegalArgumentException) {}

        try {
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.NETWORK_PROVIDER,
                    10_000L,
                    10f,
                    networkListener,
                    Looper.getMainLooper()
                )
                if (lastLocation == null) {
                    lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)?.let { loc ->
                        if (System.currentTimeMillis() - loc.time < 120_000L) {
                            handleNewLocation(loc)
                        }
                    }
                }
            }
        } catch (_: SecurityException) {}
    }

    private fun handleNewLocation(location: Location) {
        val now = System.currentTimeMillis()
        val prev = lastAcceptedLoc
        val accMeters = if (location.hasAccuracy()) location.accuracy.toDouble() else 20.0
        val moveThreshold = max(8.0, accMeters * 0.6)

        var isTeleportSpike = false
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

        if (!isAppInForeground && (trustedSpeed >= 1.0 || now - lastMovedAtMs <= MOVING_HOLD_MS)) {
            requestSync(MOVING_SYNC_GAP_MS)
        }

        if (now - lastNotifUpdateMs > 8_000L) {
            lastNotifUpdateMs = now
            updateNotification()
        }
    }

    private fun startBackgroundSyncLoop() {
        syncExecutor?.shutdownNow()
        val exec = Executors.newSingleThreadScheduledExecutor()
        syncExecutor = exec
        lastSyncStartMs = 0L
        syncQueued.set(false)
        trailingQueued.set(false)
        exec.scheduleWithFixedDelay({
            try {
                // Heartbeat even when stationary so incoming messages & pings
                // beep/vibrate promptly with screen locked!
                requestSync(IDLE_SYNC_GAP_MS)
            } catch (_: Exception) {
                // Never crash background scheduler
            }
        }, 1, 1, TimeUnit.SECONDS)
    }

    /** Uploads the latest fix at most once per minGapMs, keeping a trailing upload for the newest one. */
    private fun requestSync(minGapMs: Long) {
        val exec = syncExecutor ?: return
        if (!isRunning || isAppInForeground) return
        val wait = minGapMs - (SystemClock.elapsedRealtime() - lastSyncStartMs)
        try {
            if (wait > 0) {
                if (minGapMs < IDLE_SYNC_GAP_MS && trailingQueued.compareAndSet(false, true)) {
                    exec.schedule({
                        trailingQueued.set(false)
                        val loc = lastLocation
                        if (loc != null && loc.time != lastUploadedFixTime) requestSync(MOVING_SYNC_GAP_MS)
                    }, wait, TimeUnit.MILLISECONDS)
                }
                return
            }
            if (!syncQueued.compareAndSet(false, true)) return
            exec.execute {
                try {
                    if (isRunning && !isAppInForeground) {
                        lastSyncStartMs = SystemClock.elapsedRealtime()
                        lastUploadedFixTime = lastLocation?.time ?: 0L
                        syncActiveSessionToServer()
                    }
                } catch (_: Exception) {
                } finally {
                    syncQueued.set(false)
                    val loc = lastLocation
                    if (loc != null && loc.time != lastUploadedFixTime &&
                        System.currentTimeMillis() - lastMovedAtMs <= MOVING_HOLD_MS
                    ) {
                        requestSync(MOVING_SYNC_GAP_MS)
                    }
                }
            }
        } catch (_: Exception) {
            syncQueued.set(false)
        }
    }

    private fun syncActiveSessionToServer() {
        val session = SessionPrefs.getSession(this)
        if (session == null) {
            SosAlarm.clearIfActive(this)
            return
        }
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
        try {
            conn = (URL(API_SESSIONS_URL).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 4000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("User-Agent", "IsolaPisteAndroid/1.3")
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
            } else if (code == 401 || code == 404 || code == 410) {
                SessionPrefs.clearSession(this)
                SosAlarm.clear(this)
                seenMessageIds.clear()
                seenPingIds.clear()
                alertsInitialized = false
                alertsSessionCode = null
                updateNotification()
            }
            if (code != 200) {
                try { conn.errorStream?.close() } catch (_: Exception) {}
            }
        } catch (_: Exception) {
            // Network unavailable on slope — retry automatically on next tick
            conn?.disconnect()
        }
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

    private fun buildNotification(): Notification {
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
        }
        val stopPending = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val session = SessionPrefs.getSession(this)
        val loc = lastLocation
        val subtitle = buildString {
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

    private fun updateNotification() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        manager.notify(NOTIFICATION_ID, buildNotification())
    }
}
