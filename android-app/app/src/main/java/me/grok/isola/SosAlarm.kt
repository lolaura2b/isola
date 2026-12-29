package me.grok.isola

import android.app.KeyguardManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.PI
import kotlin.math.sin

/** Group SOS alarm played by the background service while the app is not on screen. */
object SosAlarm {
    const val CHANNEL_ID = "isola_sos_v1"
    const val ACTION_OPEN = "me.grok.isola.action.OPEN_SOS"
    const val EXTRA_SOS_ID = "me.grok.isola.extra.SOS_ID"
    private const val TAG = "isola_sos"
    private const val PREFS = "isola_sos_prefs"
    private const val KEY_SEEN = "seen"
    private const val KEY_ALARMED = "alarmed"
    private const val MAX_ALARM_MS = 90_000L
    private const val CYCLE_MS = 1600L
    private const val RATE = 22050
    private val VIBRATION = longArrayOf(0L, 500L, 120L, 500L, 120L, 300L, 60L)

    private val main = Handler(Looper.getMainLooper())
    private val shown = mutableSetOf<String>()
    private val ringing = mutableSetOf<String>()
    private var track: AudioTrack? = null
    private var vibrator: Vibrator? = null
    private var appContext: Context? = null

    @Volatile
    private var pendingOpen: String? = null

    private val alarmAttrs: AudioAttributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()

    fun createChannel(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val sound = android.net.Uri.parse("android.resource://" + context.packageName + "/" + R.raw.sos_siren)
        val channel = NotificationChannel(CHANNEL_ID, "SOS", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "Alerte quand un membre du groupe envoie un SOS"
            setShowBadge(true)
            enableLights(true)
            lightColor = 0xFFDC2626.toInt()
            enableVibration(true)
            vibrationPattern = VIBRATION
            setSound(sound, alarmAttrs)
            lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
        }
        manager.createNotificationChannel(channel)
    }

    private fun readIds(context: Context, key: String): MutableList<String> {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(key, "[]")
        val out = mutableListOf<String>()
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) out.add(arr.optString(i))
        } catch (_: Exception) {}
        return out
    }

    @Synchronized
    private fun remember(context: Context, key: String, id: String): Boolean {
        val ids = readIds(context, key)
        if (id in ids) return false
        ids.add(id)
        val kept = JSONArray(ids.takeLast(40))
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(key, kept.toString()).apply()
        return true
    }

    @Synchronized
    private fun has(context: Context, key: String, id: String): Boolean = id in readIds(context, key)

    /** The page already showed this SOS: never alarm for it in the background. */
    fun markSeen(context: Context, id: String?) {
        if (id.isNullOrBlank() || id.length > 100) return
        remember(context, KEY_SEEN, id)
    }

    /** True when the background alarm already rang for this SOS. */
    fun wasAlarmed(context: Context, id: String?): Boolean =
        !id.isNullOrBlank() && has(context, KEY_ALARMED, id)

    fun isSos(ping: JSONObject): Boolean = ping.optString("kind", "") == "help"

    fun firstName(name: String): String {
        val clean = name.trim()
        return clean.split(Regex("\\s+")).firstOrNull()?.takeIf { it.isNotEmpty() } ?: "Un ami"
    }

    private fun isBackground(context: Context): Boolean {
        if (!IsolaLocationService.isAppInForeground) return true
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        return km?.isKeyguardLocked == true
    }

    /** Called with every background sync. */
    fun onSync(context: Context, meId: String, pings: JSONArray?, names: Map<String, String>) {
        if (pings == null) return
        val app = context.applicationContext
        val live = LinkedHashMap<String, String>()
        val senders = mutableSetOf<String>()
        for (i in 0 until pings.length()) {
            val p = pings.optJSONObject(i) ?: continue
            if (!isSos(p)) continue
            val id = p.optString("id", "")
            val sender = p.optString("memberId", "")
            if (id.isEmpty() || sender.isEmpty() || sender == meId) continue
            // Pings come newest first: one SOS per skier.
            if (!senders.add(sender)) continue
            live[id] = firstName(names[sender] ?: p.optString("memberName", ""))
        }
        main.post {
            if (!IsolaLocationService.isRunning) return@post
            for (gone in shown.filter { it !in live }) remove(app, gone)
            if (!isBackground(app)) return@post
            for ((id, name) in live) {
                if (!remember(app, KEY_SEEN, id)) continue
                remember(app, KEY_ALARMED, id)
                show(app, id, name)
            }
        }
    }

    private fun notifId(id: String): Int = id.hashCode()

    private fun show(app: Context, id: String, name: String) {
        appContext = app
        val manager = app.getSystemService(NotificationManager::class.java) ?: return
        createChannel(app)
        val open = Intent(app, MainActivity::class.java).apply {
            action = ACTION_OPEN
            putExtra(EXTRA_SOS_ID, id)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPending = PendingIntent.getActivity(
            app, notifId(id), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val dismiss = Intent(app, SosDismissReceiver::class.java).putExtra(EXTRA_SOS_ID, id)
        val dismissPending = PendingIntent.getBroadcast(
            app, notifId(id), dismiss, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notif = NotificationCompat.Builder(app, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_isola)
            .setContentTitle("🆘 SOS · $name")
            .setContentText("Touchez pour voir où")
            .setColor(0xFFDC2626.toInt())
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setAutoCancel(true)
            .setContentIntent(openPending)
            .setDeleteIntent(dismissPending)
            .build()
        try {
            manager.notify(TAG, notifId(id), notif)
        } catch (_: Exception) {}
        shown.add(id)
        ringing.add(id)
        startLoop(app)
    }

    private val cycle = object : Runnable {
        override fun run() {
            if (ringing.isEmpty()) return
            playSiren()
            main.postDelayed(this, CYCLE_MS)
        }
    }

    private val timeout = Runnable { stopLoop() }

    private fun startLoop(app: Context) {
        val manager = app.getSystemService(NotificationManager::class.java)
        val channel = manager?.getNotificationChannel(CHANNEL_ID)
        if (channel != null && channel.importance == NotificationManager.IMPORTANCE_NONE) {
            ringing.clear()
            return
        }
        main.removeCallbacks(timeout)
        main.postDelayed(timeout, MAX_ALARM_MS)
        if (track == null && (channel == null || channel.sound != null)) {
            track = buildSiren()
            if (track != null) {
                main.removeCallbacks(cycle)
                // Let the notification's own alert start first, then repeat the siren.
                main.postDelayed(cycle, CYCLE_MS)
            }
        }
        if (vibrator == null && (channel == null || channel.shouldVibrate())) {
            vibrator = startVibration(app)
        }
    }

    private fun sirenSamples(): ShortArray {
        val len = (RATE * 1.15).toInt()
        val out = ShortArray(len)
        val beepLen = (RATE * 0.24).toInt()
        val step = (RATE * 0.28).toInt()
        for (b in 0 until 4) {
            val freq = if (b % 2 == 0) 1320.0 else 880.0
            val start = b * step
            for (i in 0 until beepLen) {
                val idx = start + i
                if (idx >= len) break
                val edge = minOf(i, beepLen - i, 200) / 200.0
                val phase = sin(2 * PI * freq * i / RATE)
                val square = if (phase >= 0) 1.0 else -1.0
                out[idx] = ((0.6 * square + 0.4 * phase) * edge * 0.8 * Short.MAX_VALUE).toInt().toShort()
            }
        }
        return out
    }

    private fun buildSiren(): AudioTrack? = try {
        val samples = sirenSamples()
        val t = AudioTrack.Builder()
            .setAudioAttributes(alarmAttrs)
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setTransferMode(AudioTrack.MODE_STATIC)
            .setBufferSizeInBytes(samples.size * 2)
            .build()
        t.write(samples, 0, samples.size)
        t
    } catch (_: Exception) {
        null
    }

    private fun playSiren() {
        val t = track ?: return
        try {
            val am = appContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            if (am != null && am.getStreamVolume(AudioManager.STREAM_ALARM) == 0) return
            t.stop()
            t.reloadStaticData()
            t.play()
        } catch (_: Exception) {}
    }

    private fun startVibration(app: Context): Vibrator? = try {
        val v: Vibrator? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            app.getSystemService(VibratorManager::class.java)?.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            app.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }
        if (v == null || !v.hasVibrator()) null else {
            val amps = IntArray(VIBRATION.size) { if (it % 2 == 1) 255 else 0 }
            val effect = if (v.hasAmplitudeControl()) VibrationEffect.createWaveform(VIBRATION, amps, 0)
            else VibrationEffect.createWaveform(VIBRATION, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
            } else {
                @Suppress("DEPRECATION")
                v.vibrate(effect, alarmAttrs)
            }
            v
        }
    } catch (_: Exception) {
        null
    }

    private fun stopLoop() {
        ringing.clear()
        main.removeCallbacks(cycle)
        main.removeCallbacks(timeout)
        track?.let {
            try { it.stop() } catch (_: Exception) {}
            try { it.release() } catch (_: Exception) {}
        }
        track = null
        try { vibrator?.cancel() } catch (_: Exception) {}
        vibrator = null
    }

    private fun remove(app: Context, id: String) {
        shown.remove(id)
        ringing.remove(id)
        app.getSystemService(NotificationManager::class.java)?.cancel(TAG, notifId(id))
        if (ringing.isEmpty()) stopLoop()
    }

    fun onDismissed(context: Context, id: String?) {
        if (id == null) return
        main.post { remove(context.applicationContext, id) }
    }

    /** The app is on screen again: silence the alarm and drop the SOS notifications. */
    fun clear(context: Context) {
        val app = context.applicationContext
        val run: () -> Unit = {
            stopLoop()
            val manager = app.getSystemService(NotificationManager::class.java)
            for (id in shown) manager?.cancel(TAG, notifId(id))
            shown.clear()
            try {
                manager?.activeNotifications?.filter { it.tag == TAG }?.forEach { manager.cancel(TAG, it.id) }
            } catch (_: Exception) {}
        }
        if (Looper.myLooper() == Looper.getMainLooper()) run() else main.post(run)
    }

    fun clearIfActive(context: Context) {
        main.post { if (shown.isNotEmpty() || ringing.isNotEmpty()) clear(context) }
    }

    fun handleIntent(context: Context, intent: Intent?) {
        if (intent?.action != ACTION_OPEN) return
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        val id = intent.getStringExtra(EXTRA_SOS_ID)
        intent.action = null
        if (!id.isNullOrBlank()) pendingOpen = id
        clear(context)
    }

    @Synchronized
    fun takeOpen(): String {
        val id = pendingOpen ?: ""
        pendingOpen = null
        return id
    }
}

class SosDismissReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        SosAlarm.onDismissed(context, intent.getStringExtra(SosAlarm.EXTRA_SOS_ID))
    }
}
