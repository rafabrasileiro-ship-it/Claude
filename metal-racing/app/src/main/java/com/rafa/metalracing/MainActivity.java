package com.rafa.metalracing;

import android.app.Activity;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;

public class MainActivity extends Activity implements SensorEventListener {
    private GameView view;
    private int faltando;                        // o que há de errado com o pacote de dados (Dados.OK quando está certo)
    private SensorManager sm;
    private android.os.HandlerThread sense;      // a inclinação chega numa linha própria: consultar o sistema a cada leitura não pode atrasar os toques
    private int rot; private volatile long rotAt;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        faltando = Dados.abre(this);
        if (faltando != Dados.OK) { avisoPacote(); return; }   // view fica null: o jogo só começa com o pacote de dados
        view = new GameView(this);
        // duas superfícies: a imagem 3D embaixo e a interface por cima
        android.view.SurfaceView gl = new android.view.SurfaceView(this);
        view.glSurface(gl);
        android.widget.FrameLayout f = new android.widget.FrameLayout(this);
        f.addView(gl, new android.widget.FrameLayout.LayoutParams(-1, -1));
        f.addView(view, new android.widget.FrameLayout.LayoutParams(-1, -1));
        setContentView(f);
        sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        handleLink(getIntent());
        hideBars();
        preferHighHz();
        if (android.os.Build.VERSION.SDK_INT >= 33) Voltar.liga(this);
        if (android.os.Build.VERSION.SDK_INT >= 24) try { getWindow().setSustainedPerformanceMode(true); } catch (Exception ignored) {}
    }

    @Override protected void onNewIntent(android.content.Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        handleLink(i);
    }

    /** Sem o pacote de dados não há o que mostrar: diz o que instalar. Ao voltar (onResume), o jogo entra sozinho. */
    private void avisoPacote() {
        String arquivo = "metal-racing-dados-v" + BuildConfig.DADOS_VERSAO + ".apk";
        String titulo = faltando == Dados.ANTIGO ? "Pacote de dados desatualizado" : faltando == Dados.ESTRANHO ? "Este pacote de dados não é o deste jogo" : "Falta o pacote de dados";
        String passo = faltando == Dados.ESTRANHO ? "Desinstale \"Metal Racing (dados)\" nas configurações do celular e instale o arquivo\n" : "Instale o arquivo\n";
        android.text.SpannableString s = new android.text.SpannableString(titulo + "\n\n" + passo + arquivo + "\nque traz os cenários e as músicas, e volte para o jogo.");
        s.setSpan(new android.text.style.RelativeSizeSpan(1.35f), 0, titulo.length(), 0);
        s.setSpan(new android.text.style.StyleSpan(android.graphics.Typeface.BOLD), 0, titulo.length(), 0);
        android.widget.TextView t = new android.widget.TextView(this);
        t.setText(s); t.setTextSize(18); t.setTextColor(0xFFF2F2F2); t.setBackgroundColor(0xFF121216); t.setGravity(android.view.Gravity.CENTER);
        int m = Math.round(24 * getResources().getDisplayMetrics().density); t.setPadding(m, m, m, m);
        setContentView(t);
    }

    /** Link de convite: metalracing://entrar/CODIGO?r=servidor */
    private void handleLink(android.content.Intent i) {
        if (view == null) return;   // o convite fica na intenção e é lido quando o jogo começar
        try {
            android.net.Uri u = i != null ? i.getData() : null;
            if (u == null || !"metalracing".equals(u.getScheme())) return;
            String code = u.getLastPathSegment();
            if (code != null) view.pendingInvite(code, u.getQueryParameter("r"));
            i.setData(null);
        } catch (Exception ignored) {}
    }

    /** Pede o modo de maior taxa (até 120 Hz) na mesma resolução da tela. */
    private void preferHighHz() {
        if (android.os.Build.VERSION.SDK_INT < 23) return;
        try {
            android.view.Display d = getWindowManager().getDefaultDisplay();
            android.view.Display.Mode cur = d.getMode(), best = null;
            for (android.view.Display.Mode m : d.getSupportedModes()) {
                if (m.getPhysicalWidth() != cur.getPhysicalWidth() || m.getPhysicalHeight() != cur.getPhysicalHeight()) continue;
                float r = m.getRefreshRate();
                if (r > 121f) continue;
                if (best == null || r > best.getRefreshRate() + 0.5f) best = m;
            }
            if (best != null && best.getModeId() != cur.getModeId()) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.preferredDisplayModeId = best.getModeId();
                lp.preferredRefreshRate = best.getRefreshRate();
                getWindow().setAttributes(lp);
            }
        } catch (Exception ignored) {}
    }

    @Override protected void onResume() {
        super.onResume();
        if (view == null) { if (Dados.abre(this) != faltando) getWindow().getDecorView().post(this::recreate); return; }
        view.onResume();
        Sensor a = sm != null ? sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) : null;
        if (a == null) return;
        if (sense == null) { sense = new android.os.HandlerThread("inclinacao"); sense.start(); }
        rotAt = 0; sm.registerListener(this, a, SensorManager.SENSOR_DELAY_GAME, new android.os.Handler(sense.getLooper()));
    }

    @Override protected void onPause() {
        super.onPause();
        if (sm != null) sm.unregisterListener(this);
        if (view != null) view.onPause();
    }

    @Override protected void onDestroy() { super.onDestroy(); if (view != null) view.onDestroy(); if (sense != null) sense.quitSafely(); }

    /** Android 7 a 12. */
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { if (view == null || !view.onBack()) super.onBackPressed(); }

    /** Android 13+: gesto de voltar pela API nova (obrigatória a partir do alvo 36). Classe à parte: só é carregada onde a API existe. */
    @android.annotation.TargetApi(33)
    private static final class Voltar {
        static void liga(final MainActivity a) {
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, () -> { if (!a.view.onBack()) a.moveTaskToBack(true); });
        }
    }

    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hideBars(); }

    @Override public void onSensorChanged(SensorEvent e) {
        // paisagem: eixo Y do sensor (com sensorLandscape pode inverter conforme rotação)
        long t = android.os.SystemClock.uptimeMillis(); if (rotAt == 0 || t - rotAt > 400) { rotAt = t; rot = getWindowManager().getDefaultDisplay().getRotation(); }
        view.tilt = rot == android.view.Surface.ROTATION_270 ? -e.values[1] : e.values[1];
    }

    @Override public void onAccuracyChanged(Sensor s, int a) {}

    @SuppressWarnings("deprecation")
    private void hideBars() {
        // Android 11+: API nova das barras do sistema (a barra volta só com um deslize da borda)
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            try {
                android.view.WindowInsetsController ic = getWindow().getInsetsController();
                if (ic != null) {
                    ic.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    ic.hide(android.view.WindowInsets.Type.systemBars());
                }
            } catch (Exception ignored) {}
        }
        // Android 7 a 10 (inclui o Galaxy S9): bandeiras clássicas de tela cheia imersiva.
        // Sem LAYOUT_STABLE: com ela o sistema informa o espaço das barras mesmo escondidas, e a interface encolhe à toa.
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
}
