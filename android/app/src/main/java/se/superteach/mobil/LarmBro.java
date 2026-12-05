package se.superteach.mobil;

import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import android.webkit.JavascriptInterface;

/**
 * Bron mellan webbappen och telefonen. Webbappen når den som `window.SuperTeachAndroid`.
 * Metoderna anropas på en egen tråd och rör bara larm och inställningar — aldrig sidan.
 */
final class LarmBro {
    private final Context c;

    LarmBro(Context c) {
        this.c = c.getApplicationContext();
    }

    /** Brons version — webbappen kan se vad den här appen klarar. */
    @JavascriptInterface
    public int version() {
        return 1;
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
