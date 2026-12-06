package se.superteach.mobil;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;

import org.json.JSONObject;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * SuperTeach för Android: webbappen i ett eget fönster. Det som appen lägger till är larmen — de ställs som riktiga
 * alarm i telefonen och går därför också när telefonen är låst (se Larm och LarmMottagare).
 */
public class MainActivity extends Activity {
    /** Webbappens adress. Bara sidor på den här värden visas i appen — andra länkar öppnas i webbläsaren. */
    static final String VARD = "mattias1970.github.io";
    static final String ADRESS = "https://" + VARD + "/classroom-planner/studio/";

    private WebView vy;
    private boolean laddad = false;

    @Override
    protected void onCreate(Bundle sparat) {
        super.onCreate(sparat);
        Larm.skapaKanal(this);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 1);
        }

        vy = new WebView(this);
        WebSettings s = vy.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        vy.addJavascriptInterface(new LarmBro(this), "SuperTeachAndroid");
        vy.setWebChromeClient(new WebChromeClient());
        vy.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest fraga) {
                Uri adress = fraga.getUrl();
                if (adress != null && VARD.equals(adress.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, adress));
                } catch (Exception e) {
                    // ingen app kan öppna länken
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String adress) {
                laddad = true;
                sagTill();
            }
        });
        setContentView(vy);
        if (sparat == null || vy.restoreState(sparat) == null) vy.loadUrl(ADRESS);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (Uppdatering.svar(this, intent)) return;
        setIntent(intent);
        if (laddad) sagTill();
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (Inloggning.tillbaka()) sagTillOmLaset();
    }

    @Override
    protected void onStop() {
        super.onStop();
        Inloggning.stoppad();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (laddad) sagTill();
        Uppdatering.sok(this);
    }

    /** Del 295 · Vridning: sensorn bestämmer (också med låst rotation), eller telefonens egen inställning. */
    void tillatVridning(boolean pa) {
        setRequestedOrientation(pa ? ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    }

    /** Är appen upplåst? (Uppdateringsfrågan ställs bara då.) */
    boolean arUpplast() {
        return Inloggning.arUpplast();
    }

    /** Del 298 · Svaret på en fråga om fingeravtrycket (Inloggning.bekrafta) till webbsidan. */
    void svaraBekraftat(String id, boolean ok) {
        runOnUiThread(() -> {
            if (vy != null) vy.evaluateJavascript("window.dispatchEvent(new CustomEvent('superteach-bekraftad', { detail: { id: " + JSONObject.quote(id) + ", ok: " + ok + " } }))", null);
        });
    }

    /** Säger till webbappen att låset har ändrats (den frågar själv med arUpplast). */
    void sagTillOmLaset() {
        runOnUiThread(() -> {
            if (vy != null && laddad) vy.evaluateJavascript("window.dispatchEvent(new Event('superteach-las'))", null);
        });
    }

    /** Säger till webbappen att titta efter ett larm som just gick (den hämtar det själv med hamtaLarm). */
    private void sagTill() {
        if (vy != null) vy.evaluateJavascript("window.dispatchEvent(new Event('superteach-larm'))", null);
    }

    @Override
    protected void onSaveInstanceState(Bundle ut) {
        super.onSaveInstanceState(ut);
        if (vy != null) vy.saveState(ut);
    }

    @Override
    public void onBackPressed() {
        if (vy != null && vy.canGoBack()) vy.goBack();
        else super.onBackPressed();
    }
}
