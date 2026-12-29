package me.grok.isola

import android.content.Context
import android.location.Location
import android.os.SystemClock
import java.io.File
import java.util.Locale
import java.util.UUID

/**
 * Timestamped GPS fixes kept on the phone until the page has counted them in the
 * day's outing. Lets the outing include what was skied with the screen locked.
 */
object FixLog {
    private const val FILE_NAME = "fix-log-v1.csv"
    private const val PREFS = "isola_fix_log"
    private const val KEY_ID = "id"
    private const val KEY_SEQ = "seq"
    private const val MIN_GAP_MS = 1_800L
    private const val STILL_GAP_MS = 15_000L
    private const val STILL_M = 5f
    private const val MAX_ACCURACY_M = 40f
    private const val MAX_ENTRIES = 30_000
    private const val MAX_AGE_MS = 36L * 3_600_000L
    private const val BATCH = 1_000

    private class Entry(val seq: Long, val ts: Long, val line: String)

    private val entries = ArrayDeque<Entry>()
    private var loaded = false
    private var id = ""
    private var seq = 0L
    private var lastTs = 0L
    private var last: Location? = null
    private var fileLines = 0

    private fun file(ctx: Context) = File(ctx.filesDir, FILE_NAME)

    private fun ensureLoaded(ctx: Context) {
        if (loaded) return
        loaded = true
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        id = prefs.getString(KEY_ID, null) ?: UUID.randomUUID().toString().also {
            prefs.edit().putString(KEY_ID, it).apply()
        }
        seq = prefs.getLong(KEY_SEQ, 0L)
        try {
            val f = file(ctx)
            if (f.exists()) {
                f.forEachLine { line ->
                    val parts = line.split(',')
                    if (parts.size < 7) return@forEachLine
                    val s = parts[0].toLongOrNull() ?: return@forEachLine
                    val t = parts[1].toLongOrNull() ?: return@forEachLine
                    if (s <= seq) return@forEachLine
                    entries.addLast(Entry(s, t, line))
                    fileLines++
                }
            }
        } catch (_: Exception) {}
        entries.lastOrNull()?.let {
            seq = maxOf(seq, it.seq)
            lastTs = it.ts
        }
        prune(ctx, System.currentTimeMillis())
    }

    @Synchronized
    fun append(ctx: Context, loc: Location) {
        try {
            ensureLoaded(ctx)
            if (loc.hasAccuracy() && loc.accuracy > MAX_ACCURACY_M) return
            val ageMs = (SystemClock.elapsedRealtimeNanos() - loc.elapsedRealtimeNanos) / 1_000_000L
            var ts = System.currentTimeMillis() - ageMs.coerceIn(0L, 120_000L)
            if (ts <= lastTs) {
                if (lastTs - ts > 60_000L) lastTs = 0L else return
            }
            val gap = ts - lastTs
            if (lastTs > 0L && gap < MIN_GAP_MS) return
            val prev = last
            if (prev != null && gap < STILL_GAP_MS && prev.distanceTo(loc) < STILL_M) return
            seq += 1
            val acc = if (loc.hasAccuracy()) loc.accuracy.toDouble() else 15.0
            val speed = if (loc.hasSpeed()) String.format(Locale.US, "%.2f", loc.speed) else ""
            val alt = if (loc.hasAltitude()) String.format(Locale.US, "%.1f", loc.altitude) else ""
            val line = String.format(Locale.US, "%d,%d,%.6f,%.6f,%.1f,%s,%s", seq, ts, loc.longitude, loc.latitude, acc, speed, alt)
            entries.addLast(Entry(seq, ts, line))
            lastTs = ts
            last = Location(loc)
            file(ctx).appendText(line + "\n")
            fileLines++
            if (entries.size > MAX_ENTRIES) prune(ctx, ts)
        } catch (_: Exception) {}
    }

    private fun prune(ctx: Context, now: Long) {
        var removed = false
        while (entries.isNotEmpty() && now - entries.first().ts > MAX_AGE_MS) {
            entries.removeFirst()
            removed = true
        }
        if (entries.size > MAX_ENTRIES) {
            while (entries.size > MAX_ENTRIES * 9 / 10) entries.removeFirst()
            removed = true
        }
        if (removed) rewrite(ctx)
    }

    private fun rewrite(ctx: Context) {
        try {
            val f = file(ctx)
            val tmp = File(ctx.filesDir, "$FILE_NAME.tmp")
            tmp.bufferedWriter().use { w ->
                for (e in entries) {
                    w.write(e.line)
                    w.write("\n")
                }
            }
            if (!tmp.renameTo(f)) {
                f.delete()
                tmp.renameTo(f)
            }
            fileLines = entries.size
            val acked = entries.firstOrNull()?.let { it.seq - 1 } ?: seq
            ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(KEY_SEQ, acked).apply()
        } catch (_: Exception) {}
    }

    /** First line: log id. Then one fix per line: seq,ts,lon,lat,accuracy,speed,altitude. */
    @Synchronized
    fun read(ctx: Context, afterSeq: Long): String {
        ensureLoaded(ctx)
        val sb = StringBuilder(id)
        var n = 0
        for (e in entries) {
            if (e.seq <= afterSeq) continue
            sb.append('\n').append(e.line)
            if (++n >= BATCH) break
        }
        return sb.toString()
    }

    @Synchronized
    fun ack(ctx: Context, upToSeq: Long) {
        ensureLoaded(ctx)
        var removed = false
        while (entries.isNotEmpty() && entries.first().seq <= upToSeq) {
            entries.removeFirst()
            removed = true
        }
        if (!removed) return
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(KEY_SEQ, minOf(upToSeq, seq)).apply()
        if (fileLines - entries.size > 500 || (entries.isEmpty() && fileLines > 100)) rewrite(ctx)
    }
}
