package me.grok.isola

import android.content.Context
import org.json.JSONObject

data class StoredSession(
    val code: String,
    val memberId: String,
    val token: String,
    val name: String
)

object SessionPrefs {
    private const val PREFS_NAME = "isola_native_prefs"
    private const val KEY_SESSION_JSON = "active_session_json"
    private const val KEY_BG_PROMPTED = "bg_location_prompted"
    private const val KEY_STOPPED_AT = "notif_stopped_at_ms"

    fun saveSession(context: Context, json: String?) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (json.isNullOrBlank() || json == "null") {
            prefs.edit().remove(KEY_SESSION_JSON).apply()
            return
        }
        try {
            val obj = JSONObject(json)
            val code = obj.optString("code", "").trim()
            val memberId = obj.optString("memberId", "").trim()
            val token = obj.optString("token", "").trim()
            if (code.isNotEmpty() && memberId.isNotEmpty() && token.isNotEmpty()) {
                prefs.edit().putString(KEY_SESSION_JSON, json).apply()
            } else {
                prefs.edit().remove(KEY_SESSION_JSON).apply()
            }
        } catch (_: Exception) {
            // Ignore malformed JSON
        }
    }

    fun getSession(context: Context): StoredSession? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_SESSION_JSON, null) ?: return null
        return try {
            val obj = JSONObject(raw)
            val code = obj.optString("code", "").trim()
            val memberId = obj.optString("memberId", "").trim()
            val token = obj.optString("token", "").trim()
            val name = obj.optString("name", "").trim()
            if (code.isNotEmpty() && memberId.isNotEmpty() && token.isNotEmpty()) {
                StoredSession(code, memberId, token, name)
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun clearSession(context: Context) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().remove(KEY_SESSION_JSON).apply()
    }

    fun hasPromptedBackgroundLocation(context: Context): Boolean {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_BG_PROMPTED, false)
    }

    fun markBackgroundLocationPrompted(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_BG_PROMPTED, true)
            .apply()
    }

    fun saveStoppedAt(context: Context, timestampMs: Long) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_STOPPED_AT, timestampMs)
            .apply()
    }

    fun takeStoppedAt(context: Context): Long {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val ts = prefs.getLong(KEY_STOPPED_AT, 0L)
        if (ts > 0L) {
            prefs.edit().remove(KEY_STOPPED_AT).apply()
        }
        return ts
    }
}
