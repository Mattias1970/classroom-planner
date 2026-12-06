package se.superteach.mobil;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;

/**
 * Del 305 · Ljudsignalerna vid larm: korta, diskreta toner som appen gör själv (inga ljudfiler) — samma som
 * webbappens MOBIL_LJUD. Tonen spelas som ett alarm (alarmvolymen) och klingar mjukt in och ut.
 */
final class Ljud {
    private static final int FREKVENS = 44100;

    private Ljud() { }

    /** Tonerna: frekvens (Hz), längd (ms), paus efter (ms). null = tyst. */
    private static int[][] toner(String namn) {
        if (namn == null) return null;
        switch (namn) {
            case "pip": return new int[][] { { 880, 140, 0 } };
            case "dubbelpip": return new int[][] { { 880, 110, 90 }, { 880, 110, 0 } };
            case "ding": return new int[][] { { 1047, 420, 0 }, { 784, 650, 0 } };
            case "mjuk": return new int[][] { { 523, 240, 60 }, { 659, 320, 0 } };
            default: return null;
        }
    }

    /** Spelar signalen och väntar tills den har klingat ut. Körs på en egen tråd. Falskt = tyst eller fel. */
    static boolean spela(String namn) {
        int[][] t = toner(namn);
        if (t == null) return false;
        boolean klang = "ding".equals(namn);
        int prov = 0;
        for (int[] x : t) prov += (x[1] + x[2]) * FREKVENS / 1000;
        short[] ljud = new short[prov];
        int i = 0;
        for (int[] x : t) {
            int n = x[1] * FREKVENS / 1000;
            int in = Math.max(1, FREKVENS / 100);           // 10 ms in
            int ut = Math.max(1, FREKVENS / 50);            // 20 ms ut
            for (int k = 0; k < n && i < prov; k++, i++) {
                double tid = (double) k / FREKVENS;
                double styrka = klang ? Math.exp(-4.0 * k / n) : 1.0;
                if (k < in) styrka *= (double) k / in;
                if (!klang && k > n - ut) styrka *= (double) (n - k) / ut;
                ljud[i] = (short) (Math.sin(2 * Math.PI * x[0] * tid) * styrka * 0.35 * Short.MAX_VALUE);
            }
            i += x[2] * FREKVENS / 1000;
        }
        AudioTrack spar = null;
        try {
            spar = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(FREKVENS).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setTransferMode(AudioTrack.MODE_STATIC)
                    .setBufferSizeInBytes(ljud.length * 2)
                    .build();
            spar.write(ljud, 0, ljud.length);
            spar.play();
            Thread.sleep(prov * 1000L / FREKVENS + 120);
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            if (spar != null) {
                try { spar.stop(); } catch (Exception e) { /* redan stoppad */ }
                spar.release();
            }
        }
    }
}
