package io.github.h4gi03.ritim;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import org.json.JSONObject;

/**
 * Telefonun adım sayacı (TYPE_STEP_COUNTER) açılıştan beri toplam adımı verir.
 * Günlük adımı bulmak için her günün başındaki sayaç değerini saklarız.
 * Gece yarısından hemen sonra kurulan bir alarm o anki değeri okur; uygulama her açıldığında da okunur.
 */
public final class StepStore {
    private static final String P = "ritim.steps";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(P, Context.MODE_PRIVATE); }

    static String day(long t) { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(t)); }

    /** Sayaçtan gelen bir okumayı işler. */
    static synchronized void sample(Context c, float counter) {
        SharedPreferences sp = prefs(c);
        long now = System.currentTimeMillis();
        String today = day(now);
        String baseDay = sp.getString("baseDay", null);
        float base = sp.getFloat("base", counter);
        float last = sp.getFloat("last", counter);
        SharedPreferences.Editor e = sp.edit();
        if (counter < last) { // telefon yeniden başlamış: sayaç sıfırlandı, bugünkü sayımı koru
            base = base - last;
            last = 0;
        }
        if (baseDay == null) {
            base = counter;
        } else if (!baseDay.equals(today)) {
            Calendar mid = Calendar.getInstance();
            mid.set(Calendar.HOUR_OF_DAY, 0); mid.set(Calendar.MINUTE, 0); mid.set(Calendar.SECOND, 0); mid.set(Calendar.MILLISECOND, 0);
            boolean nearMidnight = now - mid.getTimeInMillis() < 90L * 60 * 1000;
            float end = nearMidnight ? counter : last; // gece yarısına yakınsa o güne kadarki her adım dünkü
            e.putInt("d" + baseDay, Math.max(0, Math.round(end - base)));
            base = end;
        }
        e.putString("baseDay", today).putFloat("base", base).putFloat("last", counter);
        e.putInt("d" + today, Math.max(0, Math.round(counter - base)));
        e.putLong("at", now);
        e.apply();
    }

    static JSONObject history(Context c) {
        JSONObject o = new JSONObject();
        for (Map.Entry<String, ?> en : prefs(c).getAll().entrySet()) {
            String k = en.getKey();
            if (k.startsWith("d") && en.getValue() instanceof Integer) {
                try { o.put(k.substring(1), en.getValue()); } catch (Exception ignored) {}
            }
        }
        return o;
    }

    /** Bir sonraki gece yarısından birkaç dakika sonra sayacı okumak için alarm kurar. */
    static void scheduleMidnight(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Calendar t = Calendar.getInstance();
        t.add(Calendar.DAY_OF_YEAR, 1);
        t.set(Calendar.HOUR_OF_DAY, 0); t.set(Calendar.MINUTE, 2); t.set(Calendar.SECOND, 0); t.set(Calendar.MILLISECOND, 0);
        Intent i = new Intent(c, StepReceiver.class).setAction("io.github.h4gi03.ritim.STEPS_MIDNIGHT");
        PendingIntent pi = PendingIntent.getBroadcast(c, 7301, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.getTimeInMillis(), pi);
    }
}
