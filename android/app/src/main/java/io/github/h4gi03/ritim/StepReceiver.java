package io.github.h4gi03.ritim;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.Looper;

/** Gece yarısı alarmı ve telefon açılışında adım sayacını bir kez okur. */
public class StepReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        final Context c = context.getApplicationContext();
        StepStore.scheduleMidnight(c);
        if (!StepsAccess.granted(c)) return;
        final PendingResult pr = goAsync();
        readOnce(c, pr::finish);
    }

    static void readOnce(Context c, Runnable done) {
        final SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        final Sensor s = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (s == null) { done.run(); return; }
        final Handler h = new Handler(Looper.getMainLooper());
        final boolean[] fin = {false};
        final SensorEventListener[] ref = new SensorEventListener[1];
        final Runnable end = () -> {
            if (fin[0]) return;
            fin[0] = true;
            sm.unregisterListener(ref[0]);
            done.run();
        };
        ref[0] = new SensorEventListener() {
            @Override public void onSensorChanged(SensorEvent e) { StepStore.sample(c, e.values[0]); end.run(); }
            @Override public void onAccuracyChanged(Sensor sensor, int a) {}
        };
        sm.registerListener(ref[0], s, SensorManager.SENSOR_DELAY_NORMAL, 0, h);
        h.postDelayed(end, 8000);
    }
}
