package se.superteach.mobil;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Larmen: webbappen lämnar en lista med kommande larm (klockslag, rubrik, text), och telefonen ställer dem som
 * riktiga alarm. De går därför också när telefonen är låst och appen är stängd.
 */
final class Larm {
    static final String KANAL = "lektionslarm";
    static final String MINNE = "superteach";
    static final String NYCKEL = "nyckel";
    static final String RUBRIK = "rubrik";
    static final String TEXT = "text";
    static final String BLINK = "blink";
    static final String SLUT = "slut";
    /** Del 297 · Vibrationen vid larm: "av", "kort", "normal" eller "lang". */
    static final String VIBRATION = "vibration";
    /** Del 305 · Ljudsignalen vid larm: "av", "pip", "dubbelpip", "ding" eller "mjuk". */
    static final String LJUD = "ljud";
    /** Så många larm ställs som mest (ungefär en veckas lektioner). */
    static final int MAX = 60;
    /** Så länge efter att ett larm gick som webbappen fortfarande visar lektionen när den öppnas. */
    static final long FARSKT_MS = 10 * 60 * 1000L;

    private Larm() { }

    /** Kanalen som larmen visas i. Ljudlös och utan egen vibration — vibrationen sköter LarmMottagare som ett alarm. */
    static void skapaKanal(Context c) {
        NotificationChannel kanal = new NotificationChannel(KANAL, c.getString(R.string.kanal_namn), NotificationManager.IMPORTANCE_HIGH);
        kanal.setDescription(c.getString(R.string.kanal_text));
        kanal.setSound(null, null);
        kanal.enableVibration(false);
        kanal.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(kanal);
    }

    private static PendingIntent larmIntent(Context c, int plats, JSONObject larm) {
        Intent i = new Intent(c, LarmMottagare.class);
        if (larm != null) {
            i.putExtra(NYCKEL, larm.optString(NYCKEL, ""));
            i.putExtra(RUBRIK, larm.optString(RUBRIK, "Lektion"));
            i.putExtra(TEXT, larm.optString(TEXT, ""));
            i.putExtra(BLINK, larm.optBoolean(BLINK, false));
            i.putExtra(SLUT, "slut".equals(larm.optString("typ", "start")));
            i.putExtra(VIBRATION, larm.optString(VIBRATION, "normal"));
            i.putExtra(LJUD, larm.optString(LJUD, "av"));
        }
        return PendingIntent.getBroadcast(c, plats, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Får appen ställa exakta alarm? (Från Android 13 ges rätten automatiskt till alarmappar.) */
    static boolean kanStalla(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return false;
        return Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
    }

    /**
     * Ersätter alla ställda larm med listan i `json`: [{ "nyckel", "typ", "tid" (ms sedan 1970), "rubrik", "text", "blink" }].
     * Larm vars klockslag har passerat hoppas över. Listan sparas, så att larmen kan ställas om efter en omstart.
     */
    static synchronized int stall(Context c, String json) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        SharedPreferences minne = c.getSharedPreferences(MINNE, Context.MODE_PRIVATE);
        if (am == null) return 0;
        int gamla = minne.getInt("antal", 0);
        for (int i = 0; i < gamla; i++) am.cancel(larmIntent(c, i, null));
        int antal = 0;
        try {
            JSONArray lista = new JSONArray(json == null || json.isEmpty() ? "[]" : json);
            long nu = System.currentTimeMillis();
            PendingIntent visa = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            boolean exakt = kanStalla(c);
            for (int i = 0; i < lista.length() && antal < MAX; i++) {
                JSONObject larm = lista.optJSONObject(i);
                if (larm == null) continue;
                long tid = larm.optLong("tid", 0L);
                if (tid <= nu) continue;
                PendingIntent pi = larmIntent(c, antal, larm);
                if (exakt) am.setAlarmClock(new AlarmManager.AlarmClockInfo(tid, visa), pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, tid, pi);
                antal++;
            }
        } catch (Exception e) {
            // en trasig lista ställer inga larm — de gamla är redan avställda
        }
        minne.edit().putInt("antal", antal).putString("lista", json == null ? "[]" : json).apply();
        return antal;
    }

    /** Ställer om de sparade larmen — efter en omstart av telefonen eller en uppdatering av appen. */
    static void stallOm(Context c) {
        String lista = c.getSharedPreferences(MINNE, Context.MODE_PRIVATE).getString("lista", "[]");
        stall(c, lista);
    }

    /** Minns larmet som just gick, så att webbappen kan visa lektionen när den öppnas. */
    static void minns(Context c, String nyckel) {
        c.getSharedPreferences(MINNE, Context.MODE_PRIVATE).edit().putString("senaste", nyckel).putLong("senasteTid", System.currentTimeMillis()).apply();
    }

    /** Larmet som gick nyss och som webbappen inte har visat än ("" = inget). Lämnas ut en gång. */
    static synchronized String hamtaSenaste(Context c) {
        SharedPreferences minne = c.getSharedPreferences(MINNE, Context.MODE_PRIVATE);
        String nyckel = minne.getString("senaste", "");
        long tid = minne.getLong("senasteTid", 0L);
        if (nyckel == null || nyckel.isEmpty()) return "";
        minne.edit().remove("senaste").remove("senasteTid").apply();
        return System.currentTimeMillis() - tid <= FARSKT_MS ? nyckel : "";
    }
}
