package io.github.h4gi03.ritim;

import android.Manifest;
import android.app.backup.BackupManager;
import android.content.Context;
import android.content.Intent;
import android.hardware.Sensor;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Ritim'in telefona özel işleri: adım sayacı, ayarlar ekranı, Google yedeği. */
@CapacitorPlugin(
    name = "Ritim",
    permissions = { @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION }) }
)
public class RitimPlugin extends Plugin {

    private boolean hasSensor() {
        SensorManager sm = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }

    @PluginMethod
    public void stepsStatus(PluginCall call) {
        JSObject r = new JSObject();
        r.put("sensor", hasSensor());
        r.put("granted", StepsAccess.granted(getContext()));
        call.resolve(r);
    }

    @PluginMethod
    public void stepsPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 || getPermissionState("activity") == PermissionState.GRANTED) {
            stepsStatus(call);
            return;
        }
        requestPermissionForAlias("activity", call, "stepsPermCb");
    }

    @PermissionCallback
    private void stepsPermCb(PluginCall call) { stepsStatus(call); }

    /** Sayacı okur, bugünü ve geçmiş günleri döndürür. */
    @PluginMethod
    public void steps(PluginCall call) {
        final Context c = getContext().getApplicationContext();
        if (!hasSensor() || !StepsAccess.granted(c)) {
            JSObject r = new JSObject();
            r.put("ok", false);
            call.resolve(r);
            return;
        }
        StepStore.scheduleMidnight(c);
        StepReceiver.readOnce(c, () -> {
            JSObject r = new JSObject();
            r.put("ok", true);
            r.put("today", StepStore.day(System.currentTimeMillis()));
            try { r.put("days", JSObject.fromJSONObject(StepStore.history(c))); } catch (Exception e) { r.put("days", new JSObject()); }
            call.resolve(r);
        });
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /** Android'in Google Drive yedeğine "veri değişti" der; yedek telefon şarjda ve Wi-Fi'deyken alınır. */
    @PluginMethod
    public void backupChanged(PluginCall call) {
        new BackupManager(getContext()).dataChanged();
        call.resolve();
    }
}
