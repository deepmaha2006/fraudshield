package com.fraudshield.companion;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.Arrays;

/** What the app remembers. App-private storage, never backed up. */
final class Store {
    private Store() { }

    static final String NOTIFY = "android.permission.POST_NOTIFICATIONS";

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("fraudshield", Context.MODE_PRIVATE); }
    static String server(Context c) { return c.getString(R.string.server_url); }
    static String token(Context c) { return prefs(c).getString("token", ""); }
    static boolean paired(Context c) { return !token(c).isEmpty(); }

    static void pair(Context c, String token, long deviceId, String account) {
        prefs(c).edit().putString("token", token).putLong("device", deviceId).putString("account", account).putLong("cursor", -1).apply();
    }

    static void unpair(Context c) {
        prefs(c).edit().remove("token").remove("device").remove("account").remove("cursor").remove("lastCheck").apply();
    }

    /** Is this the "sms" edition? Answered from the manifest, so there is one source of truth. */
    static boolean hasSmsEdition(Context c) {
        try {
            String[] p = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            return p != null && Arrays.asList(p).contains(Manifest.permission.RECEIVE_SMS);
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    static boolean granted(Context c, String permission) { return c.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED; }
    static boolean canNotify(Context c) { return Build.VERSION.SDK_INT < 33 || granted(c, NOTIFY); }
}
