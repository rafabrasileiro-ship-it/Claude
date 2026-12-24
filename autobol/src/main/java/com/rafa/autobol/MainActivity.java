package com.rafa.autobol;

import android.app.Activity;
import android.content.Context;
import android.content.res.AssetManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Mostra o jogo (assets/index.html) em tela cheia. Nada vem da internet: tudo sai de dentro do APK. */
public class MainActivity extends Activity {
    /** Endereço reservado para conteúdo local: os módulos JavaScript não carregam por file://. */
    private static final String CASA = "appassets.androidplatform.net";
    private static final Map<String, String> TIPOS = new HashMap<>();

    static {
        TIPOS.put("html", "text/html");
        TIPOS.put("js", "text/javascript");
        TIPOS.put("css", "text/css");
        TIPOS.put("json", "application/json");
        TIPOS.put("svg", "image/svg+xml");
        TIPOS.put("png", "image/png");
        TIPOS.put("jpg", "image/jpeg");
        TIPOS.put("webp", "image/webp");
        TIPOS.put("mp3", "audio/mpeg");
        TIPOS.put("woff2", "font/woff2");
        TIPOS.put("glb", "model/gltf-binary");
    }

    private WebView web;

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);
        Window janela = getWindow();
        janela.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams p = janela.getAttributes();
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            janela.setAttributes(p);
        }
        pedeTelaRapida(janela);
        abre();
        telaCheia();
    }

    private void abre() {
        try {
            web = new WebView(this);
        } catch (RuntimeException semWebView) {
            TextView t = new TextView(this);
            t.setText(R.string.sem_webview);
            t.setTextSize(20);
            t.setPadding(60, 60, 60, 60);
            setContentView(t);
            return;
        }
        web.setLayoutParams(new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(Color.parseColor("#f7f4ec"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);

        web.setWebViewClient(new Casa(getAssets()));
        setContentView(web);
        web.loadUrl("https://" + CASA + "/index.html");
    }

    /** Escolhe a maior taxa de quadros que a tela oferece na resolução atual. */
    private void pedeTelaRapida(Window janela) {
        if (Build.VERSION.SDK_INT < 23) return;
        Display tela = ((WindowManager) getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay();
        Display.Mode atual = tela.getMode(), melhor = atual;
        for (Display.Mode m : tela.getSupportedModes()) {
            if (m.getPhysicalWidth() == atual.getPhysicalWidth() && m.getPhysicalHeight() == atual.getPhysicalHeight()
                    && m.getRefreshRate() > melhor.getRefreshRate() && m.getRefreshRate() < 121f) melhor = m;
        }
        if (melhor.getModeId() == atual.getModeId()) return;
        WindowManager.LayoutParams p = janela.getAttributes();
        p.preferredDisplayModeId = melhor.getModeId();
        janela.setAttributes(p);
    }

    private void telaCheia() {
        Window janela = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            janela.setDecorFitsSystemWindows(false);
            WindowInsetsController c = janela.getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            janela.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean temFoco) {
        super.onWindowFocusChanged(temFoco);
        if (temFoco) telaCheia();
    }

    /** Voltar: o jogo decide (pausa, fecha um menu). No título ele devolve false e o aplicativo sai. */
    @Override
    public boolean onKeyDown(int tecla, KeyEvent e) {
        if (tecla == KeyEvent.KEYCODE_BACK && web != null) {
            if (e.getRepeatCount() == 0) {
                web.evaluateJavascript("!!(window.autobol && window.autobol.voltar())", r -> {
                    if (!"true".equals(r)) finish();
                });
            }
            return true;
        }
        return super.onKeyDown(tecla, e);
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.evaluateJavascript("window.autobol && window.autobol.pausar()", null);
            web.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.autobol && window.autobol.acordar()", null);
        }
        telaCheia();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** Entrega os arquivos de assets/ como se fossem de um site; qualquer outro endereço é recusado. */
    private final class Casa extends WebViewClient {
        private final AssetManager arquivos;

        Casa(AssetManager arquivos) {
            this.arquivos = arquivos;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            if (!CASA.equals(r.getUrl().getHost())) return vazio(403, "Forbidden");
            String nome = r.getUrl().getPath();
            nome = nome == null || nome.equals("/") ? "index.html" : nome.substring(1);
            String fim = nome.substring(nome.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT), tipo = TIPOS.get(fim);
            if (tipo == null || nome.contains("..")) return vazio(404, "Not Found");
            try {
                boolean texto = tipo.startsWith("text/") || fim.equals("json") || fim.equals("svg");
                WebResourceResponse resposta = new WebResourceResponse(tipo, texto ? "utf-8" : null, arquivos.open(nome, AssetManager.ACCESS_STREAMING));
                Map<String, String> c = new HashMap<>();
                c.put("Cache-Control", "no-store");
                resposta.setResponseHeaders(c);
                return resposta;
            } catch (IOException naoTem) {
                return vazio(404, "Not Found");
            }
        }

        private WebResourceResponse vazio(int codigo, String motivo) {
            return new WebResourceResponse("text/plain", "utf-8", codigo, motivo, new HashMap<>(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !CASA.equals(r.getUrl().getHost());
        }

        /** Se o Android fechar o processo do navegador por falta de memória, abre o jogo de novo em vez de cair. */
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web && web != null) {
                ((ViewGroup) web.getParent()).removeView(web);
                web.destroy();
                web = null;
                if (!isFinishing()) abre();
            }
            return true;
        }
    }
}
