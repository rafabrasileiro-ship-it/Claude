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
    private SensorManager sm;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        view = new GameView(this);
        setContentView(view);
        sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        hideBars();
    }

    @Override protected void onResume() {
        super.onResume();
        view.onResume();
        Sensor a = sm != null ? sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) : null;
        if (a != null) sm.registerListener(this, a, SensorManager.SENSOR_DELAY_GAME);
    }

    @Override protected void onPause() {
        super.onPause();
        if (sm != null) sm.unregisterListener(this);
        view.onPause();
    }

    @Override protected void onDestroy() { super.onDestroy(); view.onDestroy(); }

    @Override public void onBackPressed() { if (!view.onBack()) super.onBackPressed(); }

    @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) hideBars(); }

    @Override public void onSensorChanged(SensorEvent e) {
        // paisagem: eixo Y do sensor (com sensorLandscape pode inverter conforme rotação)
        int rot = getWindowManager().getDefaultDisplay().getRotation();
        view.tilt = rot == android.view.Surface.ROTATION_270 ? -e.values[1] : e.values[1];
    }

    @Override public void onAccuracyChanged(Sensor s, int a) {}

    @SuppressWarnings("deprecation")
    private void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
}
