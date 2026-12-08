package se.superteach.mobil;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;

/**
 * Tar emot ett larm: telefonen vibrerar (som ett alarm, alltså också i tyst läge), ett meddelande visas och —
 * när telefonen är låst eller vilar — öppnas appen ovanpå låsskärmen med lektionen. Lampan blinkar om det är valt.
 */
public class LarmMottagare extends BroadcastReceiver {
    /**
     * Del 297 · Vibrationsmönstren (paus, vibrera, paus, vibrera …) — samma som webbappens MOBIL_VIBRATION.
     * Larmet före slut har fler korta stötar än larmet före start.
     */
    static long[] monster(String vibration, boolean slut) {
        switch (vibration == null ? "normal" : vibration) {
            case "av": return null;
            case "kort": return slut ? new long[] { 0, 120, 100, 120 } : new long[] { 0, 200 };
            case "lang": return slut ? new long[] { 0, 400, 200, 400, 200, 400, 200, 400 } : new long[] { 0, 800, 300, 800, 300, 800 };
            default: return slut ? new long[] { 0, 200, 120, 200, 120, 200 } : new long[] { 0, 400, 200, 400 };
        }
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        String nyckel = intent.getStringExtra(Larm.NYCKEL);
        if (nyckel == null) nyckel = "";
        String rubrik = intent.getStringExtra(Larm.RUBRIK);
        String text = intent.getStringExtra(Larm.TEXT);
        boolean slut = intent.getBooleanExtra(Larm.SLUT, false);
        boolean blink = intent.getBooleanExtra(Larm.BLINK, false);
        final String ljud = intent.getStringExtra(Larm.LJUD);
        final boolean medLjud = ljud != null && !"av".equals(ljud);
        long[] vibration = monster(intent.getStringExtra(Larm.VIBRATION), slut);

        Larm.skapaKanal(c);
        Larm.minns(c, nyckel);

        Intent oppna = new Intent(c, MainActivity.class);
        oppna.putExtra(Larm.NYCKEL, nyckel);
        oppna.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, nyckel.hashCode(), oppna, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification meddelande = new Notification.Builder(c, Larm.KANAL)
                .setSmallIcon(R.drawable.ikon_notis)
                .setContentTitle(rubrik == null ? "Lektion" : rubrik)
                .setContentText(text == null ? "" : text)
                // Del 317 · Påminnelsen om utskrifter har en rad per lektion — hela texten syns när meddelandet fälls ut
                .setStyle(new Notification.BigTextStyle().bigText(text == null ? "" : text))
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setShowWhen(true)
                .setWhen(System.currentTimeMillis())
                .setTimeoutAfter(15 * 60 * 1000L)
                .setContentIntent(pi)
                .setFullScreenIntent(pi, true)
                .build();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm != null) {
            try {
                nm.notify(nyckel.hashCode(), meddelande);
            } catch (SecurityException e) {
                // meddelanden är avstängda för appen — vibrationen går ändå
            }
        }

        try {
            Vibrator v = c.getSystemService(Vibrator.class);
            if (v != null && v.hasVibrator() && vibration != null) {
                AudioAttributes somAlarm = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
                v.vibrate(VibrationEffect.createWaveform(vibration, -1), somAlarm);
            }
        } catch (Exception e) {
            // vibration saknas
        }

        // Del 305 · Ljudsignalen och lampan på egna trådar; mottagaren väntar tills båda är klara
        if (blink || medLjud) {
            final PendingResult vantar = goAsync();
            final Context app = c.getApplicationContext();
            final boolean blinkar = blink;
            new Thread(() -> {
                Thread ton = null;
                try {
                    if (medLjud) { ton = new Thread(() -> Ljud.spela(ljud)); ton.start(); }
                    if (blinkar) blinka(app, 6);
                    if (ton != null) ton.join(3000);
                } catch (InterruptedException e) {
                    // avbruten — mottagaren avslutas ändå
                } finally {
                    vantar.finish();
                }
            }).start();
        }
    }

    /**
     * Den bakre kamerans lampa, eller null när telefonen saknar en. Kräver ingen kamerabehörighet.
     * Del 303 · Hittas ingen bakre kamera med lampa används första kameran som har en (vissa telefoner anger inte
     * riktningen på huvudkameran).
     */
    static String lampan(Context c) {
        try {
            return sokLampa(c);
        } catch (Exception e) {
            return null;
        }
    }

    private static String sokLampa(Context c) throws Exception {
        CameraManager kameror = c.getSystemService(CameraManager.class);
        if (kameror == null) return null;
        String reserv = null;
        for (String id : kameror.getCameraIdList()) {
            CameraCharacteristics egenskaper = kameror.getCameraCharacteristics(id);
            Boolean harLampa = egenskaper.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
            if (!Boolean.TRUE.equals(harLampa)) continue;
            Integer riktning = egenskaper.get(CameraCharacteristics.LENS_FACING);
            if (riktning != null && riktning == CameraCharacteristics.LENS_FACING_BACK) return id;
            if (reserv == null) reserv = id;
        }
        return reserv;
    }

    /** Del 303 · "ok", "saknas" eller "fel: …" — varför lampan inte blinkar, i webbappens besked. */
    static String lampStatus(Context c) {
        try {
            return sokLampa(c) != null ? "ok" : "saknas";
        } catch (Exception e) {
            return "fel: " + e.getClass().getSimpleName();
        }
    }

    /** Blinkar `antal` gånger med lampan: en kvarts sekund tänd, en kvarts sekund släckt. Körs på den tråd som anropar. */
    static void blinka(Context c, int antal) {
        try {
            CameraManager kameror = c.getSystemService(CameraManager.class);
            String lampa = lampan(c);
            if (kameror == null || lampa == null) return;
            for (int i = 0; i < antal; i++) {
                kameror.setTorchMode(lampa, true);
                Thread.sleep(250);
                kameror.setTorchMode(lampa, false);
                Thread.sleep(250);
            }
        } catch (Exception e) {
            // lampan är upptagen eller saknas
        }
    }
}
