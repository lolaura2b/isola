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
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

class IsolaLocationService : Service() {

    companion object {
        const val CHANNEL_ID = "isola_gps_tracking"
        const val NOTIFICATION_ID = 2000
        const val ACTION_START = "me.grok.isola.action.START_TRACKING"
        const val ACTION_STOP = "me.grok.isola.action.STOP_TRACKING"
        const val ACTION_REFRESH_NOTIF = "me.grok.isola.action.REFRESH_NOTIF"

        private const val API_SESSIONS_URL = "https://isola.grok.me/api/sessions"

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
    private var lastNotifUpdateMs: Long = 0L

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
        createNotificationChannel()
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
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(
                    LocationManager.GPS_PROVIDER,
                    3500L,
                    3f,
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
        } catch (_: SecurityException) {}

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
        lastLocation = location
        locationCallback?.invoke(location)

        val now = System.currentTimeMillis()
        if (now - lastNotifUpdateMs > 8_000L) {
            lastNotifUpdateMs = now
            updateNotification()
        }
    }

    private fun startBackgroundSyncLoop() {
        syncExecutor?.shutdownNow()
        val exec = Executors.newSingleThreadScheduledExecutor()
        syncExecutor = exec
        exec.scheduleWithFixedDelay({
            try {
                // When app is in foreground, the WebView already syncs with segment matching.
                // When screen is locked or app is in background, native service syncs directly!
                if (!isAppInForeground) {
                    syncActiveSessionToServer()
                }
            } catch (_: Exception) {
                // Never crash background scheduler
            }
        }, 2, 4, TimeUnit.SECONDS)
    }

    private fun syncActiveSessionToServer() {
        val session = SessionPrefs.getSession(this) ?: return
        val loc = lastLocation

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
                    if (loc.hasSpeed()) put("speed", loc.speed.toDouble()) else put("speed", JSONObject.NULL)
                    if (loc.hasBearing()) put("heading", loc.bearing.toDouble()) else put("heading", JSONObject.NULL)
                    if (loc.hasAccuracy()) put("accuracy", loc.accuracy.toDouble()) else put("accuracy", JSONObject.NULL)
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
                connectTimeout = 8000
                readTimeout = 8000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("User-Agent", "IsolaPisteAndroid/1.1")
            }
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(payload.toString())
                writer.flush()
            }
            val code = conn.responseCode
            if (code == 401 || code == 404 || code == 410) {
                SessionPrefs.clearSession(this)
                updateNotification()
            }
        } catch (_: Exception) {
            // Network unavailable on slope — retry automatically on next tick
        } finally {
            conn?.disconnect()
        }
    }

    private fun createNotificationChannel() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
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
        manager.createNotificationChannel(channel)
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
