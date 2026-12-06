package se.superteach.mobil;

import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

/**
 * Del 292 · Inloggning med fingeravtryck. Appen är låst när den startas och när den har legat i bakgrunden en stund.
 * Låst visar webbappen bara lektionen som ett larm har öppnat — allt annat kräver fingeravtrycket.
 * Telefonens skärmlås (PIN eller mönster) fungerar som reserv, så att appen alltid går att öppna.
 * Tiden för de två senaste inloggningarna sparas: webbappen tar bort GitHub-inloggningen när det har gått mer än
 * sex månader mellan två inloggningar — och aldrig annars.
 */
final class Inloggning {
    /** Så länge appen får ligga i bakgrunden utan att låsas. */
    static final long LAS_EFTER_MS = 60 * 1000L;

    private static volatile boolean upplast = false;
    private static volatile long stoppad = 0L;
    private static volatile boolean visas = false;

    private Inloggning() { }

    /** Fingeravtryck (BiometricPrompt) finns från Android 9. På äldre telefoner är appen aldrig låst. */
    static boolean finns() {
        return Build.VERSION.SDK_INT >= 28;
    }

    static boolean arUpplast() {
        return upplast || !finns();
    }

    /** Appen lämnar skärmen. */
    static void stoppad() {
        stoppad = System.currentTimeMillis();
    }

    /** Appen kommer tillbaka: har den varit borta längre än en minut låses den. Sant = den låstes nu. */
    static boolean tillbaka() {
        if (upplast && stoppad > 0L && System.currentTimeMillis() - stoppad > LAS_EFTER_MS) {
            upplast = false;
            return true;
        }
        return false;
    }

    /** Tiden för inloggningen före den senaste (ms sedan 1970), 0 = det finns ingen. */
    static long foregaende(Context c) {
        return c.getSharedPreferences(Larm.MINNE, Context.MODE_PRIVATE).getLong("inloggadForegaende", 0L);
    }

    private static void inloggad(MainActivity a) {
        SharedPreferences minne = a.getSharedPreferences(Larm.MINNE, Context.MODE_PRIVATE);
        long senaste = minne.getLong("inloggadSenaste", 0L);
        minne.edit().putLong("inloggadForegaende", senaste).putLong("inloggadSenaste", System.currentTimeMillis()).apply();
        upplast = true;
        a.sagTillOmLaset();
        Uppdatering.sok(a);
    }

    /** Visar telefonens fråga om fingeravtryck. */
    static void lasUpp(final MainActivity a) {
        if (arUpplast()) {
            a.sagTillOmLaset();
            return;
        }
        if (visas || a.isFinishing()) return;
        if (Build.VERSION.SDK_INT < 28) return;
        try {
            BiometricPrompt.Builder fraga = new BiometricPrompt.Builder(a)
                    .setTitle("Lås upp SuperTeach")
                    .setSubtitle("Logga in med fingeravtrycket");
            if (Build.VERSION.SDK_INT >= 30) {
                fraga.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else {
                fraga.setNegativeButton("Avbryt", a.getMainExecutor(), (d, vilken) -> { });
            }
            visas = true;
            fraga.build().authenticate(new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult resultat) {
                    visas = false;
                    inloggad(a);
                }

                @Override
                public void onAuthenticationError(int kod, CharSequence text) {
                    visas = false;
                    // Telefonen har varken fingeravtryck eller skärmlås: då finns inget att logga in med, och appen ska ändå fungera
                    if (kod == BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS || kod == BiometricPrompt.BIOMETRIC_ERROR_HW_NOT_PRESENT
                            || kod == BiometricPrompt.BIOMETRIC_ERROR_NO_DEVICE_CREDENTIAL) {
                        inloggad(a);
                    }
                }
            });
        } catch (Exception e) {
            visas = false;
            inloggad(a);
        }
    }

    /**
     * Del 298 · Fingeravtrycket på begäran (för att öppna en elevlista eller visa namnen): visar telefonens fråga och
     * svarar webbsidan med händelsen 'superteach-bekraftad' { id, ok }. Låset påverkas inte. Har telefonen varken
     * fingeravtryck eller skärmlås finns inget att bekräfta med — då är svaret ja, som vid inloggningen.
     */
    static void bekrafta(final MainActivity a, final String id, String syfte) {
        if (Build.VERSION.SDK_INT < 28 || a.isFinishing()) {
            a.svaraBekraftat(id, true);
            return;
        }
        try {
            BiometricPrompt.Builder fraga = new BiometricPrompt.Builder(a)
                    .setTitle("Bekräfta med fingeravtrycket")
                    .setSubtitle(syfte == null || syfte.isEmpty() ? "SuperTeach" : syfte);
            if (Build.VERSION.SDK_INT >= 30) {
                fraga.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else {
                fraga.setNegativeButton("Avbryt", a.getMainExecutor(), (d, vilken) -> a.svaraBekraftat(id, false));
            }
            fraga.build().authenticate(new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult resultat) {
                    a.svaraBekraftat(id, true);
                }

                @Override
                public void onAuthenticationError(int kod, CharSequence text) {
                    boolean ingetLas = kod == BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS || kod == BiometricPrompt.BIOMETRIC_ERROR_HW_NOT_PRESENT
                            || kod == BiometricPrompt.BIOMETRIC_ERROR_NO_DEVICE_CREDENTIAL;
                    a.svaraBekraftat(id, ingetLas);
                }
            });
        } catch (Exception e) {
            a.svaraBekraftat(id, true);
        }
    }
}
