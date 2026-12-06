package se.superteach.mobil;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.Build;
import android.webkit.JavascriptInterface;

/**
 * Bron mellan webbappen och telefonen. Webbappen når den som `window.SuperTeachAndroid`.
 * Metoderna anropas på en egen tråd och rör bara larm och inställningar — aldrig sidan.
 */
final class LarmBro {
    private final Context c;
    private final MainActivity huvud;

    LarmBro(MainActivity huvud) {
        this.huvud = huvud;
        this.c = huvud.getApplicationContext();
    }

    /** Brons version — webbappen kan se vad den här appen klarar. */
    @JavascriptInterface
    public int version() {
        return 8;
    }

    /** Del 305 · Spelar ljudsignalen ("pip", "dubbelpip", "ding", "mjuk") som ett alarm, på en egen tråd. Falskt = tyst. */
    @JavascriptInterface
    public boolean ljud(String namn) {
        if (namn == null || "av".equals(namn)) return false;
        new Thread(() -> Ljud.spela(namn)).start();
        return true;
    }

    /**
     * Del 303 · Vibrerar med mönstret "vibrera,paus,vibrera,…" i millisekunder. Webbvyn kan inte vibrera själv, så
     * testlarmet och känningarna när fingret hålls kvar går hit. `larm` = som ett alarm, alltså också i tyst läge.
     * Svarar falskt när telefonen inte kan vibrera.
     */
    @JavascriptInterface
    public boolean vibrera(String monster, boolean larm) {
        try {
            String[] delar = monster == null ? new String[0] : monster.split(",");
            if (delar.length == 0 || delar.length > 40) return false;
            long[] tider = new long[delar.length + 1];
            tider[0] = 0;
            long summa = 0;
            for (int i = 0; i < delar.length; i++) {
                tider[i + 1] = Math.max(0, Math.min(5000, Long.parseLong(delar[i].trim())));
                summa += tider[i + 1];
            }
            if (summa == 0) return false;
            Vibrator v = c.getSystemService(Vibrator.class);
            if (v == null || !v.hasVibrator()) return false;
            VibrationEffect effekt = VibrationEffect.createWaveform(tider, -1);
            if (larm) v.vibrate(effekt, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            else v.vibrate(effekt);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Del 303 · Vilken lampa appen hittade: "ok", "saknas" eller "fel: …" — så att webbappen kan förklara. */
    @JavascriptInterface
    public String lampStatus() {
        return LarmMottagare.lampStatus(c);
    }

    /**
     * Del 298 · Visar telefonens fråga om fingeravtrycket, t.ex. innan en elevlista öppnas eller namnen visas. Svaret kommer
     * som händelsen 'superteach-bekraftad' med { id, ok } — `id` är det webbsidan skickade.
     */
    @JavascriptInterface
    public void bekrafta(String id, String syfte) {
        huvud.runOnUiThread(() -> Inloggning.bekrafta(huvud, id, syfte));
    }

    /**
     * Del 297 · Blinkar med lampan `antal` gånger (högst sex) — direkt, utan kameran, som larmet gör. Svarar falskt
     * när telefonen saknar lampa. Blinkningen sker på en egen tråd, så svaret kommer direkt.
     */
    @JavascriptInterface
    public boolean lampa(int antal) {
        if (LarmMottagare.lampan(c) == null) return false;
        final int n = Math.max(1, Math.min(6, antal));
        new Thread(() -> LarmMottagare.blinka(c, n)).start();
        return true;
    }

    /** Del 296 · Knappen Sök efter uppdatering i webbappen: söker direkt och säger vad som hände. */
    @JavascriptInterface
    public void sokUppdatering() {
        huvud.runOnUiThread(() -> Uppdatering.sok(huvud, true));
    }

    /**
     * Del 295 · Medan ett diagram är öppet får telefonen vridas — också när skärmrotationen är låst — så att diagrammet
     * kan visas liggande. Stängs diagrammet följer appen telefonens egen inställning igen.
     */
    @JavascriptInterface
    public void tillatVridning(boolean pa) {
        huvud.runOnUiThread(() -> huvud.tillatVridning(pa));
    }

    /** Del 292 · Är appen upplåst med fingeravtrycket? */
    @JavascriptInterface
    public boolean arUpplast() {
        return Inloggning.arUpplast();
    }

    /** Del 292 · Visar telefonens fråga om fingeravtryck. När inloggningen är klar skickas händelsen 'superteach-las' till sidan. */
    @JavascriptInterface
    public void lasUpp() {
        huvud.runOnUiThread(() -> Inloggning.lasUpp(huvud));
    }

    /** Del 292 · Tiden för inloggningen före den senaste, i ms sedan 1970 som text ("0" = det finns ingen). */
    @JavascriptInterface
    public String foregaendeInloggning() {
        return String.valueOf(Inloggning.foregaende(c));
    }

    /** Del 292 · Appens byggnummer. */
    @JavascriptInterface
    public int bygge() {
        return Uppdatering.egenVersion(huvud);
    }

    /** Ersätter de ställda larmen med listan (JSON). Svarar med antalet ställda larm. */
    @JavascriptInterface
    public int sattLarm(String json) {
        return Larm.stall(c, json);
    }

    /** Larmet som gick nyss och inte har visats än, eller "" — lämnas ut en gång. */
    @JavascriptInterface
    public String hamtaLarm() {
        return Larm.hamtaSenaste(c);
    }

    /** Vad som saknas för att larmen ska fungera fullt ut: "" = inget, annars "meddelanden", "helskarm" och/eller "exakt" med komma emellan. */
    @JavascriptInterface
    public String saknas() {
        StringBuilder ut = new StringBuilder();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null || !nm.areNotificationsEnabled()) ut.append("meddelanden");
        if (nm != null && Build.VERSION.SDK_INT >= 34 && !nm.canUseFullScreenIntent()) ut.append(ut.length() > 0 ? "," : "").append("helskarm");
        if (!Larm.kanStalla(c)) ut.append(ut.length() > 0 ? "," : "").append("exakt");
        return ut.toString();
    }
}
