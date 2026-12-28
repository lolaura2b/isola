# Keep JavascriptInterface methods for WebView bridge
-keepclassmembers class me.grok.isola.MainActivity$IsolaNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
