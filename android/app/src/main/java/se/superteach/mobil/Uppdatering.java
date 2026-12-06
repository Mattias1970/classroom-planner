package se.superteach.mobil;

import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Del 292 · Uppdateringar: appen tittar själv efter en nyare version under Releases på GitHub, frågar först och
 * installerar sedan. Data och inloggning ligger kvar — Android byter bara ut programmet.
 */
final class Uppdatering {
    static final String KALLA = "https://github.com/Mattias1970/classroom-planner/releases/download/android-senaste/";
    /** Åtgärden som Android svarar med när installationen har prövats (se MainActivity.onNewIntent). */
    static final String SVAR = "se.superteach.mobil.INSTALLERAD";
    /**
     * Så ofta appen tittar efter en ny version: varje gång den öppnas, men högst var femtonde minut.
     * (Del 296: var sjätte timme tidigare — då kom frågan inte samma kväll som en ny version byggdes.)
     */
    private static final long MELLANRUM_MS = 15 * 60 * 1000L;
    /** Så länge ”Senare” gäller för en och samma version. */
    private static final long SENARE_MS = 24 * 60 * 60 * 1000L;
    private static volatile boolean pagar = false;

    private Uppdatering() { }

    /** Appens eget byggnummer. */
    static int egenVersion(MainActivity a) {
        try {
            return a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    private static byte[] hamta(String adress, int maxByte) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(adress).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("Cache-Control", "no-cache");
        try (InputStream in = c.getInputStream(); ByteArrayOutputStream ut = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                ut.write(buf, 0, n);
                if (ut.size() > maxByte) throw new java.io.IOException("för stort svar");
            }
            return ut.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    /** Tittar efter en ny version i bakgrunden när appen öppnas (högst var femtonde minut). Finns en nyare ställs frågan. */
    static void sok(final MainActivity a) {
        sok(a, false);
    }

    /**
     * Del 296 · `tvinga` = knappen Sök efter uppdatering: söker direkt, frågar också om ”Senare” valdes nyss, och säger
     * vad som hände — att appen är uppdaterad, eller att sökningen inte gick.
     */
    static void sok(final MainActivity a, final boolean tvinga) {
        final SharedPreferences minne = a.getSharedPreferences(Larm.MINNE, android.content.Context.MODE_PRIVATE);
        long nu = System.currentTimeMillis();
        // Frågan ställs bara i en upplåst app — annars prövas det igen efter inloggningen
        if (!a.arUpplast() || pagar) return;
        if (!tvinga && nu - minne.getLong("uppdateringSokt", 0L) < MELLANRUM_MS) return;
        pagar = true;
        minne.edit().putLong("uppdateringSokt", nu).apply();
        if (tvinga) Toast.makeText(a, "Söker efter en ny version …", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            try {
                JSONObject svar = new JSONObject(new String(hamta(KALLA + "version.json?t=" + System.currentTimeMillis(), 20000), "UTF-8"));
                final int ny = svar.optInt("bygge", 0);
                final int egen = egenVersion(a);
                boolean senare = !tvinga && minne.getInt("uppdateringSenare", 0) == ny && System.currentTimeMillis() - minne.getLong("uppdateringSenareTid", 0L) < SENARE_MS;
                if (ny > egen && egen > 0 && !senare) a.runOnUiThread(() -> fraga(a, ny, egen));
                else if (tvinga) a.runOnUiThread(() -> Toast.makeText(a, "Du har den senaste versionen (" + egen + ").", Toast.LENGTH_LONG).show());
            } catch (final Exception e) {
                // inget nät eller ingen release — nästa försök när appen öppnas igen
                if (tvinga) a.runOnUiThread(() -> Toast.makeText(a, "Kunde inte söka efter uppdateringar: " + e.getMessage(), Toast.LENGTH_LONG).show());
            } finally {
                pagar = false;
            }
        }).start();
    }

    private static void fraga(final MainActivity a, final int ny, int egen) {
        if (a.isFinishing() || !a.arUpplast()) return;
        final SharedPreferences minne = a.getSharedPreferences(Larm.MINNE, android.content.Context.MODE_PRIVATE);
        new AlertDialog.Builder(a)
                .setTitle("Ny version av SuperTeach")
                .setMessage("Version " + ny + " finns (du har " + egen + "). Vill du uppdatera nu? Dina data och din inloggning ligger kvar.")
                .setPositiveButton("Uppdatera", (d, vilken) -> installera(a))
                .setNegativeButton("Senare", (d, vilken) -> minne.edit().putInt("uppdateringSenare", ny).putLong("uppdateringSenareTid", System.currentTimeMillis()).apply())
                .show();
    }

    /** Hämtar den nya appen och lämnar den till Android, som frågar användaren en sista gång innan den installeras. */
    private static void installera(final MainActivity a) {
        Toast.makeText(a, "Hämtar uppdateringen …", Toast.LENGTH_LONG).show();
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(KALLA + "SuperTeach.apk").openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(60000);
                PackageInstaller installerare = a.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams hur = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                int id = installerare.createSession(hur);
                PackageInstaller.Session session = installerare.openSession(id);
                try (InputStream in = c.getInputStream(); OutputStream ut = session.openWrite("SuperTeach.apk", 0, -1)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) ut.write(buf, 0, n);
                    session.fsync(ut);
                } finally {
                    c.disconnect();
                }
                Intent svar = new Intent(a, MainActivity.class);
                svar.setAction(SVAR);
                int flaggor = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                session.commit(PendingIntent.getActivity(a, 7, svar, flaggor).getIntentSender());
                session.close();
            } catch (final Exception e) {
                a.runOnUiThread(() -> Toast.makeText(a, "Uppdateringen kunde inte hämtas: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    /** Androids svar på installationen. Sant = svaret var till uppdateringen (och är omhändertaget). */
    static boolean svar(MainActivity a, Intent intent) {
        if (intent == null || !SVAR.equals(intent.getAction())) return false;
        int lage = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (lage == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent bekrafta = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (bekrafta != null) {
                try {
                    a.startActivity(bekrafta);
                } catch (Exception e) {
                    Toast.makeText(a, "Android kunde inte visa installationen.", Toast.LENGTH_LONG).show();
                }
            }
        } else if (lage == PackageInstaller.STATUS_SUCCESS) {
            Toast.makeText(a, "SuperTeach är uppdaterad.", Toast.LENGTH_LONG).show();
        } else if (lage != PackageInstaller.STATUS_FAILURE_ABORTED) {
            String varfor = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            Toast.makeText(a, "Uppdateringen gick inte att installera" + (varfor == null ? "." : ": " + varfor), Toast.LENGTH_LONG).show();
        }
        return true;
    }
}
