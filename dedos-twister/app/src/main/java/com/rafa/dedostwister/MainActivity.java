package com.rafa.dedostwister;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.media.AudioManager;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

import java.util.Locale;

/**
 * Abre o jogo (assets/index.html) em tela cheia dentro de um WebView.
 * Só carrega os arquivos do próprio app; por isso é seguro expor a voz ao JavaScript.
 */
public class MainActivity extends Activity {

    private WebView web;
    private TextToSpeech tts;
    private volatile boolean voiceReady;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC); // botões de volume mudam o som do jogo
        startVoice();

        web = new WebView(this);
        web.setBackgroundColor(0xFF13132F);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHapticFeedbackEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                 // guarda recordes e opções
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);                           // a fonte grande do sistema quebraria o tapete

        web.addJavascriptInterface(new Voice(), "AndroidVoice");

        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
        hideSystemBars();
    }

    /** Voz do juiz em português, se o aparelho tiver. */
    private void startVoice() {
        try {
            tts = new TextToSpeech(getApplicationContext(), status -> {
                TextToSpeech t = tts;
                if (status != TextToSpeech.SUCCESS || t == null) return;
                int result = t.setLanguage(new Locale("pt", "BR"));
                voiceReady = result != TextToSpeech.LANG_MISSING_DATA
                        && result != TextToSpeech.LANG_NOT_SUPPORTED;
                t.setSpeechRate(1.15f);
            });
        } catch (Exception e) {
            tts = null; // sem voz: o jogo continua só com texto e sons
        }
    }

    /** Chamado pelo JavaScript como window.AndroidVoice. */
    public final class Voice {
        @JavascriptInterface
        public void speak(String text) {
            TextToSpeech t = tts;
            if (t != null && voiceReady) t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "juiz");
        }

        @JavascriptInterface
        public void stop() {
            TextToSpeech t = tts;
            if (t != null) t.stop();
        }

        @JavascriptInterface
        public boolean isReady() {
            return voiceReady;
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** Voltar: o jogo trata (pausa, volta de tela); no menu, fecha o app. */
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.handleBack ? window.handleBack() : false", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("window.DT_pause && window.DT_pause()", null); // pausa a partida
        if (tts != null) tts.stop();
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        tts = null;
        web.destroy();
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
}
