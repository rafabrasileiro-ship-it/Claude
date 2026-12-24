package com.rafa.combate;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Tela única: a página do jogo embutida no app. O Java só cuida de hospedar, procurar partidas e tela cheia. */
public class MainActivity extends Activity {
    private static final int PORT = 3000;
    private static final String HOME = "file:///android_asset/index.html";
    private static final int BG = Color.parseColor("#100D0B");
    private static GameServer server;

    static synchronized void stopServer() {
        if (server != null) { server.stop(); server = null; }
    }

    private WebView web;
    private volatile boolean searching;

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        openWeb();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void openWeb() {
        web = new WebView(this);
        web.setBackgroundColor(BG);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setTextZoom(100); // o layout do jogo não depende do tamanho de fonte do sistema
        web.addJavascriptInterface(new Bridge(), "AndroidHost");
        web.setWebViewClient(new WebViewClient() {
            // a ponte só existe para a página do app: nenhum endereço externo abre aqui dentro
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().startsWith(HOME); }
            @SuppressWarnings("deprecation")
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return !url.startsWith(HOME); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // sem memória: reabre o jogo
                v.destroy(); openWeb(); return true;
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
    }

    private final class Bridge {
        /** Começa a hospedar. Devolve "" ou a mensagem de erro. */
        @JavascriptInterface public String host() {
            synchronized (MainActivity.class) {
                if (server == null) {
                    final android.content.res.AssetManager am = getApplicationContext().getAssets();
                    GameServer s = new GameServer(PORT, name -> {
                        try (InputStream in = am.open(name)) {
                            ByteArrayOutputStream bo = new ByteArrayOutputStream();
                            byte[] buf = new byte[16384]; int n;
                            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                            return bo.toByteArray();
                        }
                    });
                    try { s.start(); } catch (IOException e) { return "Não foi possível criar a partida (porta " + PORT + " em uso)"; }
                    server = s;
                }
            }
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
                try {
                    Intent svc = new Intent(MainActivity.this, ServerService.class);
                    if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc); else startService(svc);
                } catch (Exception ignored) { /* sem o serviço a partida ainda funciona com o app aberto */ }
            });
            return "";
        }

        @JavascriptInterface public void stopHost() {
            stopService(new Intent(MainActivity.this, ServerService.class));
            stopServer();
        }

        /** Procura partidas no Wi-Fi e devolve a lista em window.onHosts([...]). */
        @JavascriptInterface public void discover() {
            if (searching) return;
            searching = true;
            new Thread(() -> {
                WifiManager.MulticastLock lock = null;
                try {
                    WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                    if (wm != null) { lock = wm.createMulticastLock("combate"); lock.acquire(); }
                } catch (Exception ignored) { }
                final String found = GameServer.discover(1400, GameServer.broadcastAddresses()).toString();
                if (lock != null && lock.isHeld()) lock.release();
                searching = false;
                runOnUiThread(() -> web.evaluateJavascript("window.onHosts&&onHosts(" + found + ")", null));
            }, "combate-busca").start();
        }

        @JavascriptInterface public void share(String text) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Convidar para o Combate")));
        }
    }

    @SuppressWarnings("deprecation")
    private void fullscreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.hide(WindowInsets.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) fullscreen();
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.onBack&&onBack())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
}
