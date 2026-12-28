package com.fraudshield.companion;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

/** What the app remembers. App-private storage, never backed up. */
final class Store {
    private Store() { }

    static final String NOTIFY = "android.permission.POST_NOTIFICATIONS";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("fraudshield", Context.MODE_PRIVATE); }
    static String server(Context c) { return c.getString(R.string.server_url); }
    static String token(Context c) { return prefs(c).getString("token", ""); }
    static boolean paired(Context c) { return !token(c).isEmpty(); }

    static void pair(Context c, String token, long deviceId, String account) {
        prefs(c).edit().putString("token", token).putLong("device", deviceId).putString("account", account).putLong("cursor", -1).putBoolean("mail", false).putBoolean("sms", false).apply();
    }

    static void unpair(Context c) {
        // "sent" stays: the same messages must not go out again after pairing anew.
        SharedPreferences p = prefs(c);
        p.edit().remove("token").remove("device").remove("account").remove("cursor").remove("lastCheck").remove("sms").remove("mail")
            .remove("smsCursor").remove("smsSince").remove("oldDone").remove("oldBad").apply();
    }

    // The user's two choices. Both start as "off"; phones connected with version 2.0 already had e-mail warnings.
    static boolean wantsSms(Context c) { return prefs(c).getBoolean("sms", false); }
    static boolean wantsMail(Context c) { return prefs(c).getBoolean("mail", paired(c)); }
    static boolean smsAllowed(Context c) { return granted(c, Manifest.permission.RECEIVE_SMS) && granted(c, Manifest.permission.READ_SMS); }

    /** Switching SMS on: new messages from now, and older ones back to `from`. */
    static void startSms(Context c, long from) {
        SharedPreferences p = prefs(c);
        long now = System.currentTimeMillis();
        p.edit().putBoolean("sms", true).putLong("smsSince", p.getLong("smsSince", now)).putLong("smsCursor", Math.min(from, p.getLong("smsCursor", now)))
            .putInt("oldDone", 0).putInt("oldBad", 0).apply();
    }

    /** True for the first caller only. Remembers the last 1500 messages as short keys, never their text. */
    static synchronized boolean claim(Context c, String key) {
        String all = prefs(c).getString("sent", "");
        if (("," + all).contains("," + key + ",")) return false;
        all += key + ",";
        for (int n = all.length() - 1500 * 17; n > 0; n = 0) all = all.substring(all.indexOf(',', n) + 1);
        prefs(c).edit().putString("sent", all).commit();
        return true;
    }

    static synchronized void release(Context c, String key) {
        prefs(c).edit().putString("sent", ("," + prefs(c).getString("sent", "")).replace("," + key + ",", ",").substring(1)).commit();
    }

    static boolean granted(Context c, String permission) { return c.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED; }
    static boolean canNotify(Context c) { return Build.VERSION.SDK_INT < 33 || granted(c, NOTIFY); }
}
