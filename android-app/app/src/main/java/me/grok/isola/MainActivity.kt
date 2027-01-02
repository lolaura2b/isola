package me.grok.isola

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.location.Location
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Base64
import android.view.View
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import java.io.File
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    companion object {
        private const val BASE_URL = "https://isola.grok.me"
        private const val ALLOWED_HOST = "isola.grok.me"
    }

    private lateinit var webView: WebView
    private lateinit var splashOverlay: LinearLayout
    private lateinit var statusLabel: TextView
    private lateinit var retryButton: Button

    private var pageLoadedOnce = false
    private var pendingStartTracking = false

    private val foregroundPermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val fine = results[Manifest.permission.ACCESS_FINE_LOCATION] == true
        val coarse = results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (fine || coarse || hasLocationPermission()) {
            IsolaLocationService.start(this)
            maybePromptBackgroundLocation()
        }
        pendingStartTracking = false
    }

    private val backgroundPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ ->
        // Whether granted or declined, foreground service continues running
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        splashOverlay = findViewById(R.id.splashOverlay)
        statusLabel = findViewById(R.id.statusLabel)
        retryButton = findViewById(R.id.retryButton)

        retryButton.setOnClickListener {
            retryButton.visibility = View.GONE
            statusLabel.text = "Reconnexion à Isola 2000…"
            webView.reload()
        }

        setupWebView()
        setupBackNavigation()
        IsolaLocationService.closeAppCallback = {
            runOnUiThread {
                if (!isFinishing && !isDestroyed) {
                    finishAndRemoveTask()
                }
            }
        }

        if (savedInstanceState == null) SosAlarm.handleIntent(this, intent)
        val initialUrl = extractDeepLinkUrl(intent) ?: BASE_URL
        webView.loadUrl(initialUrl)

        // Request location + notification permissions right away so status bar icon & GPS are ready
        requestPermissionsAndStartTracking()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        SosAlarm.handleIntent(this, intent)
        val deepUrl = extractDeepLinkUrl(intent)
        if (deepUrl != null) {
            webView.loadUrl(deepUrl)
        }
    }

    override fun onResume() {
        super.onResume()
        IsolaLocationService.onAppForegrounded()
        SosAlarm.clear(this)
        IsolaLocationService.locationCallback = { loc ->
            runOnUiThread { pushLocationToWebView(loc) }
        }
        IsolaLocationService.stateCallback = { active ->
            runOnUiThread { pushTrackingStateToWebView(active) }
        }
        webView.onResume()
        pushTrackingStateToWebView(IsolaLocationService.isRunning)
        IsolaLocationService.lastLocation?.let { pushLocationToWebView(it) }
        pushForegroundToWebView(true)
    }

    override fun onPause() {
        IsolaLocationService.locationCallback = null
        IsolaLocationService.stateCallback = null
        pushForegroundToWebView(false)
        IsolaLocationService.onAppBackgrounded()
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        IsolaLocationService.isAppInForeground = false
        IsolaLocationService.locationCallback = null
        IsolaLocationService.stateCallback = null
        IsolaLocationService.closeAppCallback = null
        webView.destroy()
        super.onDestroy()
    }

    private fun extractDeepLinkUrl(intent: Intent?): String? {
        val data = intent?.data ?: return null
        return if (data.scheme == "https" && data.host == ALLOWED_HOST) {
            data.toString()
        } else {
            null
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView.setBackgroundColor(Color.parseColor("#0B1F3A"))
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            setGeolocationEnabled(true)
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = true
            loadWithOverviewMode = true
            userAgentString = "$userAgentString IsolaPisteAndroid/1.7"
        }

        webView.addJavascriptInterface(IsolaNativeBridge(), "IsolaNative")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                val allowed = origin != null && origin.startsWith("https://$ALLOWED_HOST")
                callback?.invoke(origin, allowed, false)
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url ?: return false
                if (url.scheme == "https" && url.host == ALLOWED_HOST) {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, url))
                    true
                } catch (_: Exception) {
                    false
                }
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                super.onPageCommitVisible(view, url)
                injectNativeBridgeScript()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                pageLoadedOnce = true
                splashOverlay.visibility = View.GONE
                injectNativeBridgeScript()
                pushTrackingStateToWebView(IsolaLocationService.isRunning)
                IsolaLocationService.lastLocation?.let { pushLocationToWebView(it) }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true && !pageLoadedOnce) {
                    splashOverlay.visibility = View.VISIBLE
                    statusLabel.text = "Réseau indisponible sur les pistes. Vérifie ta connexion."
                    retryButton.visibility = View.VISIBLE
                }
            }
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else if (IsolaLocationService.isRunning) {
                    // Keep GPS service alive in background instead of killing the activity
                    moveTaskToBack(true)
                } else {
                    finish()
                }
            }
        })
    }

    private fun hasLocationPermission(): Boolean {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun hasBackgroundLocationPermission(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true
        return ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_BACKGROUND_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun requestPermissionsAndStartTracking() {
        val needed = mutableListOf<String>()
        if (!hasLocationPermission()) {
            needed.add(Manifest.permission.ACCESS_FINE_LOCATION)
            needed.add(Manifest.permission.ACCESS_COARSE_LOCATION)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val notifGranted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!notifGranted) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        if (needed.isEmpty()) {
            IsolaLocationService.start(this)
            maybePromptBackgroundLocation()
        } else {
            pendingStartTracking = true
            foregroundPermissionsLauncher.launch(needed.toTypedArray())
        }
    }

    private fun maybePromptBackgroundLocation() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        if (hasBackgroundLocationPermission()) return
        if (SessionPrefs.hasPromptedBackgroundLocation(this)) return

        SessionPrefs.markBackgroundLocationPrompted(this)
        AlertDialog.Builder(this)
            .setTitle("Suivi GPS écran verrouillé")
            .setMessage(
                "Pour que tes amis continuent de voir ta position en direct quand ton écran est verrouillé sur les pistes, choisis « Toujours autoriser » pour la localisation."
            )
            .setPositiveButton("Autoriser en arrière-plan") { _, _ ->
                requestBackgroundLocationNow()
            }
            .setNegativeButton("Plus tard", null)
            .show()
    }

    private fun requestBackgroundLocationNow() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        if (hasBackgroundLocationPermission()) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // Android 11+ opens app location settings directly via requestPermission or settings intent
            try {
                backgroundPermissionLauncher.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
            } catch (_: Exception) {
                openAppSettings()
            }
        } else {
            backgroundPermissionLauncher.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        }
    }

    private fun openAppSettings() {
        val intent = Intent(
            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            Uri.fromParts("package", packageName, null)
        )
        startActivity(intent)
    }

    private fun pushLocationToWebView(loc: Location) {
        if (!pageLoadedOnce) return
        val json = JSONObject().apply {
            put("lon", loc.longitude)
            put("lat", loc.latitude)
            put("accuracy", if (loc.hasAccuracy()) loc.accuracy.toDouble() else 15.0)
            put("speed", if (loc.hasSpeed()) loc.speed.toDouble() else JSONObject.NULL)
            put("heading", if (loc.hasBearing()) loc.bearing.toDouble() else JSONObject.NULL)
            put("altitude", if (loc.hasAltitude()) loc.altitude else JSONObject.NULL)
            put("timestamp", loc.time)
        }
        val js = "window.__isolaPushNativeFix && window.__isolaPushNativeFix($json);"
        webView.evaluateJavascript(js, null)
    }

    private fun pushForegroundToWebView(active: Boolean) {
        if (!pageLoadedOnce) return
        webView.evaluateJavascript("window.__isolaNativeForeground && window.__isolaNativeForeground($active);", null)
    }

    private fun pushTrackingStateToWebView(active: Boolean) {
        if (!pageLoadedOnce) return
        val js = "window.__isolaNativeTrackingState && window.__isolaNativeTrackingState($active);"
        webView.evaluateJavascript(js, null)
    }

    private fun injectNativeBridgeScript() {
        val script = """
            (function() {
              if (window.__isolaBridgeInstalled) return;
              window.__isolaBridgeInstalled = true;

              var CREDS_KEY = 'isola-session-creds-v1';
              function syncCredsToNative() {
                try {
                  var raw = localStorage.getItem(CREDS_KEY);
                  if (window.IsolaNative && window.IsolaNative.setSession) {
                    window.IsolaNative.setSession(raw || '');
                  }
                } catch (e) {}
              }

              // 1. Sync current session immediately + whenever localStorage changes
              syncCredsToNative();
              var origSetItem = Storage.prototype.setItem;
              var origRemoveItem = Storage.prototype.removeItem;
              Storage.prototype.setItem = function(k, v) {
                origSetItem.apply(this, arguments);
                if (k === CREDS_KEY) syncCredsToNative();
              };
              Storage.prototype.removeItem = function(k) {
                origRemoveItem.apply(this, arguments);
                if (k === CREDS_KEY) syncCredsToNative();
              };
              window.addEventListener('storage', function(e) {
                if (!e.key || e.key === CREDS_KEY) syncCredsToNative();
              });

              // 2. Feed native Android ForegroundService GPS fixes into navigator.geolocation watchers
              var watchers = new Map();
              var nextWatchId = 900001;
              var lastNativePos = null;

              function toGeoPosition(fix) {
                return {
                  coords: {
                    latitude: fix.lat,
                    longitude: fix.lon,
                    accuracy: fix.accuracy != null ? fix.accuracy : 12,
                    altitude: fix.altitude != null ? fix.altitude : null,
                    altitudeAccuracy: null,
                    heading: fix.heading != null ? fix.heading : null,
                    speed: fix.speed != null ? fix.speed : null
                  },
                  timestamp: fix.timestamp || Date.now()
                };
              }

              var backupWatchIds = new Map();
              var origClearFn = null;
              function clearAllBackupWatches() {
                if (!origClearFn || backupWatchIds.size === 0) return;
                backupWatchIds.forEach(function(bId) {
                  try { origClearFn(bId); } catch (e) {}
                });
                backupWatchIds.clear();
              }

              window.__isolaPushNativeFix = function(fix) {
                if (!fix || typeof fix.lat !== 'number' || typeof fix.lon !== 'number') return;
                var pos = toGeoPosition(fix);
                lastNativePos = pos;
                clearAllBackupWatches();
                if (typeof window.__isolaNativeLocation === 'function') {
                  try { window.__isolaNativeLocation(fix); } catch (e) {}
                }
                watchers.forEach(function(cb) {
                  try { cb(pos); } catch (e) {}
                });
              };

              if (navigator.geolocation) {
                var origWatch = navigator.geolocation.watchPosition.bind(navigator.geolocation);
                var origClear = navigator.geolocation.clearWatch.bind(navigator.geolocation);
                var origGet = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
                origClearFn = origClear;

                navigator.geolocation.watchPosition = function(success, error, options) {
                  var nativeRunning = false;
                  try {
                    if (window.IsolaNative && window.IsolaNative.setTrackingEnabled) {
                      window.IsolaNative.setTrackingEnabled(true);
                    }
                    if (window.IsolaNative && window.IsolaNative.isTrackingEnabled) {
                      nativeRunning = !!window.IsolaNative.isTrackingEnabled();
                    }
                  } catch (e) {}
                  var id = nextWatchId++;
                  watchers.set(id, success);
                  if (lastNativePos) {
                    setTimeout(function() { try { success(lastNativePos); } catch (e) {} }, 0);
                  } else if (!nativeRunning) {
                    // Only start browser backup if native GPS service is not running; cleared on first native fix
                    var backupId = origWatch(function(p) {
                      if (!lastNativePos) success(p);
                    }, function() {}, options);
                    backupWatchIds.set(id, backupId);
                  }
                  return id;
                };

                navigator.geolocation.clearWatch = function(id) {
                  watchers.delete(id);
                  var backupId = backupWatchIds.get(id);
                  if (backupId != null) {
                    backupWatchIds.delete(id);
                    try { origClear(backupId); } catch (e) {}
                  }
                };

                navigator.geolocation.getCurrentPosition = function(success, error, options) {
                  if (lastNativePos) {
                    success(lastNativePos);
                    return;
                  }
                  origGet(success, error, options);
                };
              }

              // 3. Support navigator.share via native Android share sheet
              if (!navigator.share && window.IsolaNative && window.IsolaNative.share) {
                navigator.share = function(data) {
                  return new Promise(function(resolve) {
                    window.IsolaNative.share(
                      (data && data.title) || 'Isola Piste',
                      (data && data.text) || '',
                      (data && data.url) || ''
                    );
                    resolve();
                  });
                };
              }
            })();
        """.trimIndent()
        webView.evaluateJavascript(script, null)
    }

    inner class IsolaNativeBridge {
        @JavascriptInterface
        fun getPlatform(): String = "android"

        @JavascriptInterface
        fun sosAlarmSupported(): Boolean = true

        @JavascriptInterface
        fun markSosSeen(id: String?) {
            try { SosAlarm.markSeen(applicationContext, id) } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun sosWasAlarmed(id: String?): Boolean =
            try { SosAlarm.wasAlarmed(applicationContext, id) } catch (_: Exception) { false }

        @JavascriptInterface
        fun takeSosOpen(): String =
            try { SosAlarm.takeOpen() } catch (_: Exception) { "" }

        @JavascriptInterface
        fun setSession(json: String?) {
            SessionPrefs.saveSession(this@MainActivity, json)
            IsolaLocationService.onSessionChanged(this@MainActivity)
        }

        @JavascriptInterface
        fun setTrackingEnabled(enabled: Boolean) {
            runOnUiThread {
                if (enabled) {
                    if (!IsolaLocationService.isRunning) {
                        requestPermissionsAndStartTracking()
                    }
                } else {
                    if (IsolaLocationService.isRunning) {
                        IsolaLocationService.stop(this@MainActivity)
                    }
                }
            }
        }

        @JavascriptInterface
        fun isTrackingEnabled(): Boolean = IsolaLocationService.isRunning

        /** Android 1.7+: stops tracking and closes the Android task completely. */
        @JavascriptInterface
        fun exitApp() {
            runOnUiThread {
                if (IsolaLocationService.isRunning) {
                    IsolaLocationService.stop(this@MainActivity)
                }
                if (!isFinishing && !isDestroyed) {
                    finishAndRemoveTask()
                }
            }
        }

        /** Android 1.7+: returns and clears the stop time (ms) saved when Arrêter was tapped in the notification. */
        @JavascriptInterface
        fun takeStoppedAt(): Long =
            try { SessionPrefs.takeStoppedAt(applicationContext) } catch (_: Exception) { 0L }

        @JavascriptInterface
        fun isForeground(): Boolean = IsolaLocationService.isAppInForeground

        @JavascriptInterface
        fun readFixLog(afterSeq: Double): String =
            try { FixLog.read(applicationContext, afterSeq.toLong()) } catch (_: Exception) { "" }

        @JavascriptInterface
        fun ackFixLog(upToSeq: Double) {
            try { FixLog.ack(applicationContext, upToSeq.toLong()) } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun requestBackgroundLocation() {
            runOnUiThread { requestBackgroundLocationNow() }
        }

        @JavascriptInterface
        fun shareImage(title: String?, fileName: String?, base64Png: String?): Boolean {
            return try {
                if (base64Png.isNullOrEmpty() || base64Png.length > 14_000_000) return false
                val bytes = Base64.decode(base64Png, Base64.DEFAULT)
                if (bytes.size < 8 || bytes[0] != 0x89.toByte() || bytes[1] != 'P'.code.toByte()) return false
                val dir = File(cacheDir, "shared").apply { mkdirs() }
                dir.listFiles()?.forEach { it.delete() }
                val safe = (fileName ?: "").replace(Regex("[^A-Za-z0-9._-]"), "").take(80)
                val name = if (safe.endsWith(".png") && safe.length > 4) safe else "isola-piste.png"
                val file = File(dir, name)
                file.writeBytes(bytes)
                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", file)
                val subject = title?.takeIf { it.isNotBlank() } ?: "Isola Piste"
                runOnUiThread {
                    try {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "image/png"
                            putExtra(Intent.EXTRA_STREAM, uri)
                            putExtra(Intent.EXTRA_SUBJECT, subject)
                            clipData = ClipData.newRawUri(subject, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "Partager mon récap"))
                    } catch (_: Exception) {}
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        /** Android 1.6+: opens the Android share sheet with a file. Content is base64. */
        @JavascriptInterface
        fun shareFile(fileName: String?, mime: String?, base64: String?): Boolean {
            return try {
                if (base64.isNullOrEmpty() || base64.length > 20_000_000) return false
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                if (bytes.isEmpty()) return false
                val dir = File(cacheDir, "shared").apply { mkdirs() }
                dir.listFiles()?.forEach { it.delete() }
                val safe = (fileName ?: "").replace(Regex("[^A-Za-z0-9._-]"), "").take(80)
                val name = if (safe.length > 2) safe else "isola-trace.json"
                val file = File(dir, name)
                file.writeBytes(bytes)
                val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", file)
                val type = mime?.takeIf { it.matches(Regex("[A-Za-z0-9.+-]+/[A-Za-z0-9.+-]+")) } ?: "application/octet-stream"
                runOnUiThread {
                    try {
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            this.type = type
                            putExtra(Intent.EXTRA_STREAM, uri)
                            putExtra(Intent.EXTRA_SUBJECT, name)
                            clipData = ClipData.newRawUri(name, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        startActivity(Intent.createChooser(intent, "Partager"))
                    } catch (_: Exception) {}
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun share(title: String, text: String, url: String) {
            runOnUiThread {
                val body = listOf(text, url).filter { it.isNotBlank() }.joinToString("\n")
                val intent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_SUBJECT, title)
                    putExtra(Intent.EXTRA_TEXT, body)
                }
                startActivity(Intent.createChooser(intent, "Partager"))
            }
        }
    }
}
