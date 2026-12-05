package se.superteach.mobil;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Efter en omstart av telefonen, eller en uppdatering av appen, ställs de sparade larmen om. */
public class StartMottagare extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String vad = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(vad) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(vad)) {
            Larm.skapaKanal(c);
            Larm.stallOm(c);
        }
    }
}
