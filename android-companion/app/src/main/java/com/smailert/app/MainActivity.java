package com.smailert.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.DialogInterface;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.Settings;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The live Smailert site, full screen, so the app always has the same design as the site.
 * Around it: sharing into the app, file picking and saving, printing, and the "This phone" switch,
 * which assets/bridge.js adds to the Integrations page.
 */
public class MainActivity extends Activity {
    static final String PAGE = "page";
    private static final int PICK = 1, SAVE = 2, ALLOW = 3;

    private final Handler main = new Handler(Looper.getMainLooper());
    private String server;
    private FrameLayout root;
    private WebView web;
    private View splash, offline;
    private WebMessagePort port;
    private ValueCallback<Uri[]> picker;
    private byte[] toSave;
    private String sharedText, sharedImage;
    private boolean failed;

    // ------------------------------------------------------------ screen
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        server = Store.server(this);
        Alerts.createChannels(this);
        root = new FrameLayout(this);
        setContentView(root);
        build();
        AlertJob.start(this);
        if (!take(getIntent())) load(Store.prefs(this).getBoolean("opened", false) ? "/dashboard.html" : "/index.html");
    }

    @SuppressLint("SetJavaScriptEnabled") // only our own site is ever loaded, see Links
    private void build() {
        root.removeAllViews();
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " SmailertApp/3");
        web.setBackgroundColor(0xFFFFFFFF);
        web.setWebViewClient(new Links());
        web.setWebChromeClient(new Picker());
        root.addView(web, fill());
        offline = offlineView();
        offline.setVisibility(View.GONE);
        root.addView(offline, fill());
        splash = new SplashView(this);
        root.addView(splash, fill());
    }

    private static FrameLayout.LayoutParams fill() { return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT); }

    private void load(String path) { failed = false; web.loadUrl(server + path); }

    private View offlineView() {
        int d = (int) getResources().getDisplayMetrics().density;
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setPadding(28 * d, 28 * d, 28 * d, 28 * d);
        l.setBackgroundColor(0xFF1A1AE6);
        TextView t = new TextView(this);
        t.setText(getString(R.string.offline_title).toUpperCase());
        t.setTextColor(0xFFFFFFFF); t.setTextSize(38); t.setTypeface(null, android.graphics.Typeface.BOLD);
        TextView x = new TextView(this);
        x.setText(R.string.offline_text);
        x.setTextColor(0xFFFFFFFF); x.setTextSize(17); x.setPadding(0, 12 * d, 0, 24 * d);
        Button b = new Button(this);
        b.setText(R.string.retry); b.setAllCaps(false); b.setTextSize(17); b.setTextColor(0xFF0F1114);
        b.setBackgroundColor(0xFFFF4B14);
        b.setPadding(28 * d, 0, 28 * d, 0);
        b.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                failed = false;
                splash.setAlpha(1); splash.setVisibility(View.VISIBLE);
                offline.setVisibility(View.GONE);
                if (web.getUrl() == null) load("/index.html"); else web.reload();
            }
        });
        l.addView(t); l.addView(x);
        l.addView(b, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, 54 * d));
        return l;
    }

    private void hideSplash() {
        if (splash.getVisibility() != View.VISIBLE) return;
        splash.animate().alpha(0).setDuration(260).withEndAction(new Runnable() {
            @Override public void run() { splash.setVisibility(View.GONE); }
        });
    }

    // ------------------------------------------------------------ pages and links
    private final class Links extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String provider = r.isForMainFrame() ? Site.socialStart(server, u.toString()) : null;
            if (provider != null) { startSocial(provider); return true; }
            if (!r.isForMainFrame() || Site.isOwn(server, u.toString())) return false;
            // Everything else opens outside: the app itself only ever shows our own site.
            String scheme = String.valueOf(u.getScheme());
            if (r.hasGesture() && (scheme.equals("https") || scheme.equals("http") || scheme.equals("mailto") || scheme.equals("tel"))) open(new Intent(scheme.equals("tel") ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u));
            return true;
        }

        @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { closePort(); }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            failed = true;
            offline.setVisibility(View.VISIBLE);
            hideSplash();
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (failed || !Site.isOwn(server, url)) return;
            offline.setVisibility(View.GONE);
            Store.prefs(MainActivity.this).edit().putBoolean("opened", true).apply();
            CookieManager.getInstance().flush(); // stay signed in after the app is closed
            connect();
            main.postDelayed(new Runnable() { @Override public void run() { hideSplash(); } }, 350);
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // Low memory: Android stopped the page. Start it again and keep the app open.
            closePort();
            root.removeView(v);
            v.destroy();
            build();
            load("/dashboard.html");
            return true;
        }
    }

    // ------------------------------------------------------------ sign in with Google, GitHub or Apple
    /**
     * Google refuses its sign-in page inside an app's web view, so it opens in the phone's browser. The browser comes
     * back with a code that only works together with a secret that never leaves this app.
     */
    private void startSocial(String provider) {
        String secret = Site.newSecret();
        Store.prefs(this).edit().putString("socialSecret", secret).putLong("socialAt", System.currentTimeMillis()).apply();
        Bundle tab = new Bundle();
        tab.putBinder("android.support.customtabs.extra.SESSION", null); // Chrome then opens it as a sheet over the app
        open(new Intent(Intent.ACTION_VIEW, Uri.parse(server + "/api/auth/" + provider + "/start?app=" + Site.hash(secret))).putExtras(tab));
    }

    private String socialCode;

    /** Gives the code and the secret to our own page, which signs in with them. */
    private void deliverSocial() {
        String secret = Store.prefs(this).getString("socialSecret", null), path = Uri.parse(String.valueOf(web.getUrl())).getPath();
        if (port == null || socialCode == null || !"/login.html".equals(path)) return;
        String code = socialCode;
        socialCode = null;
        Store.prefs(this).edit().remove("socialSecret").remove("socialAt").apply();
        if (secret == null) return; // not asked for by this app
        try { tell(json("social").put("code", code).put("secret", secret)); } catch (JSONException e) { /* cannot happen */ }
    }

    private void open(Intent i) {
        try { startActivity(i); } catch (ActivityNotFoundException e) { toast("No app can open this."); }
    }

    private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }

    @Override
    public void onBackPressed() {
        if (offline.getVisibility() != View.VISIBLE && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    // ------------------------------------------------------------ a private line to our own page
    /**
     * A message channel, not addJavascriptInterface: that would also be visible to frames of other sites.
     * The port is sent to our own address only, together with a one-time word that just our script knows.
     */
    private void connect() {
        final String word = UUID.randomUUID().toString();
        String js;
        try { js = Api.read(getAssets().open("bridge.js")); } catch (java.io.IOException e) { return; }
        web.evaluateJavascript("(" + js.trim() + ")(" + JSONObject.quote(word) + ")", new ValueCallback<String>() {
            @Override public void onReceiveValue(String r) {
                if (!"true".equals(r) || !Site.isOwn(server, web.getUrl())) return;
                closePort();
                WebMessagePort[] ports = web.createWebMessageChannel();
                port = ports[0];
                port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort p, WebMessage m) {
                        try { handle(new JSONObject(m.getData())); } catch (JSONException e) { /* not ours */ }
                    }
                }, main);
                web.postWebMessage(new WebMessage(word, new WebMessagePort[] {ports[1]}), Uri.parse(server));
            }
        });
    }

    private void closePort() {
        if (port == null) return;
        try { port.close(); } catch (IllegalStateException e) { /* already closed */ }
        port = null;
    }

    private void tell(JSONObject o) {
        if (port != null) port.postMessage(new WebMessage(o.toString()));
    }

    private JSONObject json(String type) {
        try { return new JSONObject().put("t", type); } catch (JSONException e) { throw new IllegalStateException(e); }
    }

    private void tellState() {
        try {
            tell(json("state")
                .put("sms", Store.wantsSms(this))
                .put("smsAllowed", Store.smsAllowed(this))
                .put("smsLocked", smsRefused && !Store.smsAllowed(this))
                .put("mail", Store.wantsMail(this))
                .put("old", Store.prefs(this).getLong("smsCursor", 0) < Store.prefs(this).getLong("smsSince", 0))
                .put("notify", Store.canNotify(this))
                .put("paired", Store.paired(this))
                .put("device", Store.prefs(this).getLong("device", 0))
                .put("account", Store.prefs(this).getString("account", ""))
                .put("lastCheck", Store.prefs(this).getLong("lastCheck", 0))
                .put("battery", ((PowerManager) getSystemService(POWER_SERVICE)).isIgnoringBatteryOptimizations(getPackageName()))
                .put("model", Build.MANUFACTURER + " " + Build.MODEL));
        } catch (JSONException e) { /* cannot happen: all keys are set */ }
    }

    private void handle(JSONObject m) throws JSONException {
        String t = m.getString("t");
        if (t.equals("hello")) { tellState(); deliverShare(); deliverSocial(); }
        else if (t.equals("allow")) askConsent(m.getString("what").equals("sms"), m.optInt("days"));
        else if (t.equals("off")) {
            if (m.getString("what").equals("sms")) Store.prefs(this).edit().putBoolean("sms", false).remove("smsCursor").remove("smsSince").apply();
            else Store.prefs(this).edit().putBoolean("mail", false).apply();
            tellState();
        } else if (t.equals("unlock")) openAppInfo(m.optBoolean("other"));
        else if (t.equals("pair") && m.getString("token").startsWith("fsd_")) {
            Store.pair(this, m.getString("token"), m.getLong("id"), m.getString("account"));
            finishChoice();
        } else if (t.equals("unpair")) { AlertJob.stop(this); Store.unpair(this); tellState(); }
        else if (t.equals("test")) Alerts.show(this, 0, "sms", "Smailert test", new JSONObject().put("verdict", "malicious").put("risk", 92).put("scam", "only a test"));
        else if (t.equals("background")) openBackgroundSettings();
        else if (t.equals("print")) ((PrintManager) getSystemService(PRINT_SERVICE)).print("Smailert report", web.createPrintDocumentAdapter("Smailert report"), new PrintAttributes.Builder().build());
        else if (t.equals("save")) {
            toSave = Base64.decode(m.getString("data"), Base64.DEFAULT);
            pick(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(m.getString("type")).putExtra(Intent.EXTRA_TITLE, m.getString("name")), SAVE);
        }
    }

    // ------------------------------------------------------------ permission: first our own words, then Android's question
    private boolean askedSms, smsRefused;
    private int days;

    private void askConsent(final boolean sms, int back) {
        askedSms = sms;
        days = back == 7 || back == 30 ? back : 0;
        new AlertDialog.Builder(this)
            .setTitle(sms ? "Let Smailert read your SMS?" : "Get e-mail warnings here?")
            .setMessage(sms
                ? "Smailert reads each new SMS" + (days > 0 ? ", and the SMS of the last " + days + " days" : "") + ". The text goes to your Smailert account over a secure connection, is checked for scams, and is saved there in your detections.\n\n"
                    + "Messages that are only an OTP stay on this phone. In other messages the OTP digits are hidden first.\n\nYou can switch this off at any time on this page."
                : "This phone asks your account about every 15 minutes for new warnings from your connected Gmail. Dangerous ones ring, suspicious ones arrive quietly.\n\nYou can switch this off at any time on this page.")
            .setPositiveButton("Continue", new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) { askAndroid(); }
            })
            .setNegativeButton("Not now", new DialogInterface.OnClickListener() {
                @Override public void onClick(DialogInterface d, int w) { tellState(); }
            })
            .setOnCancelListener(new DialogInterface.OnCancelListener() {
                @Override public void onCancel(DialogInterface d) { tellState(); }
            })
            .show();
    }

    private void askAndroid() {
        List<String> want = new ArrayList<String>();
        if (askedSms && !Store.smsAllowed(this)) { want.add(Manifest.permission.RECEIVE_SMS); want.add(Manifest.permission.READ_SMS); }
        if (!Store.canNotify(this)) want.add(Store.NOTIFY);
        if (want.isEmpty()) answered(); else requestPermissions(want.toArray(new String[0]), ALLOW);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code == ALLOW) answered();
    }

    private void answered() {
        if (askedSms && !Store.smsAllowed(this)) {
            // Refused by the user, or by Android: apps from outside a store need "Allow restricted settings" first.
            // The page then shows the steps. The choice is finished in onResume when the user comes back.
            smsRefused = true;
            tellState();
        } else if (Store.paired(this)) finishChoice();
        else tell(json("allowed")); // the page makes the connection and answers with "pair"
    }

    private void finishChoice() {
        if (askedSms) Store.startSms(this, System.currentTimeMillis() - days * 24L * 60 * 60 * 1000);
        else Store.prefs(this).edit().putBoolean("mail", true).apply();
        smsRefused = false;
        AlertJob.start(this);
        tellState();
    }

    /**
     * The screen with "Allow restricted settings" in its menu. Xiaomi puts its own app page in front of
     * Android's, and that menu can be missing there, so the page offers Android's own one as a second way.
     */
    private void openAppInfo(boolean android) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
        if (android) {
            try {
                startActivity(new Intent(i).setComponent(new ComponentName("com.android.settings", "com.android.settings.applications.InstalledAppDetails")));
                return;
            } catch (RuntimeException e) { /* not on this version */ }
        }
        open(i);
    }

    /** Xiaomi, Redmi and Poco stop apps in the background until "Autostart" is on. */
    private void openBackgroundSettings() {
        if (Build.MANUFACTURER.equalsIgnoreCase("xiaomi")) {
            try {
                startActivity(new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")));
                return;
            } catch (RuntimeException e) { /* not on this version */ }
        }
        openAppInfo(false);
    }

    // ------------------------------------------------------------ shared into the app, or opened from an alert
    private boolean take(Intent i) {
        if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
        String a = String.valueOf(i.getAction());
        String page = String.valueOf(i.getStringExtra(PAGE));
        if (a.equals("com.smailert.OPEN") && page.matches("/detections\\.html(\\?open=\\d{1,10})?")) { load(page); return true; }
        if (a.equals(Intent.ACTION_VIEW)) {
            Uri u = i.getData();
            if (u == null || !"smailert".equals(u.getScheme()) || !"login".equals(u.getHost())) return false;
            String code = u.getQueryParameter("code");
            // Any page or app can call this address. Without a sign-in that was started here in the last 10 minutes nothing happens.
            if (code == null || code.length() > 2000 || System.currentTimeMillis() - Store.prefs(this).getLong("socialAt", 0) > 600000) return false;
            socialCode = code;
            load("/login.html");
            return true;
        }
        if (a.equals(Intent.ACTION_PROCESS_TEXT)) sharedText = text(i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT));
        else if (a.equals(Intent.ACTION_SEND)) {
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null && "content".equals(u.getScheme())) readImage(u);
            else sharedText = text(i.getCharSequenceExtra(Intent.EXTRA_TEXT));
        } else return false;
        load("/analyzer.html" + (sharedText == null ? "?tab=screenshot" : ""));
        return true;
    }

    private static String text(CharSequence s) {
        String t = s == null ? "" : s.toString().trim();
        return t.isEmpty() ? null : t.substring(0, Math.min(t.length(), 10000));
    }

    private void readImage(final Uri u) {
        new Thread() {
            @Override public void run() {
                String r = null;
                try {
                    String type = String.valueOf(getContentResolver().getType(u));
                    r = "data:" + (type.startsWith("image/") ? type : "image/jpeg") + ";base64," + Base64.encodeToString(Api.bytes(getContentResolver().openInputStream(u), 4 << 20), Base64.NO_WRAP);
                } catch (Exception e) { /* r stays null */ }
                final String image = r;
                main.post(new Runnable() {
                    @Override public void run() {
                        if (image == null) toast("That picture could not be read, or is larger than 4 MB.");
                        sharedImage = image;
                        deliverShare();
                    }
                });
            }
        }.start();
    }

    /** Hands the shared item to the checking page once that page is open and signed in. */
    private void deliverShare() {
        String path = Uri.parse(String.valueOf(web.getUrl())).getPath();
        if (port == null || !"/analyzer.html".equals(path)) return;
        try {
            if (sharedText != null) { tell(json("text").put("text", sharedText)); sharedText = null; }
            if (sharedImage != null) { tell(json("image").put("image", sharedImage)); sharedImage = null; }
        } catch (JSONException e) { /* cannot happen */ }
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); take(i); }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (smsRefused && Store.smsAllowed(this)) { smsRefused = false; answered(); } // back from the settings with SMS allowed
        tellState();
    }

    @Override protected void onPause() { web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }

    @Override
    protected void onDestroy() {
        closePort();
        main.removeCallbacksAndMessages(null);
        root.removeAllViews();
        web.destroy();
        super.onDestroy();
    }

    // ------------------------------------------------------------ choosing and saving files
    private final class Picker extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (picker != null) picker.onReceiveValue(null);
            picker = cb;
            pick(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), PICK);
            return true;
        }
    }

    private void pick(Intent i, int code) {
        try { startActivityForResult(i, code); } catch (ActivityNotFoundException e) { onActivityResult(code, RESULT_CANCELED, null); toast("No file app was found."); }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        final Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == PICK && picker != null) {
            picker.onReceiveValue(u == null ? null : new Uri[] {u});
            picker = null;
        } else if (code == SAVE) {
            final byte[] b = toSave;
            toSave = null;
            if (u == null || b == null) return;
            new Thread() {
                @Override public void run() {
                    boolean ok = true;
                    try { OutputStream o = getContentResolver().openOutputStream(u); try { o.write(b); } finally { o.close(); } } catch (Exception e) { ok = false; }
                    final String s = ok ? "Saved." : "The file could not be saved.";
                    main.post(new Runnable() { @Override public void run() { toast(s); } });
                }
            }.start();
        }
    }
}
