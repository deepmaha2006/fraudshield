package com.smailert.app;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * JNI bridge to the Rust smailert-android library.
 * Provides offline, network-free pre-screening of SMS messages.
 * Falls back gracefully when the native library is unavailable.
 */
public class SmailertNative {
    private static final boolean AVAILABLE;

    static {
        boolean loaded = false;
        try {
            System.loadLibrary("smailert_android");
            loaded = true;
        } catch (UnsatisfiedLinkError ignored) {
            // Native library not present (e.g. unsupported ABI or development build).
        }
        AVAILABLE = loaded;
    }

    /** True if the native library is loaded and usable. */
    public static boolean isAvailable() { return AVAILABLE; }

    /**
     * Analyze a message for scam/phishing indicators using local Rust logic.
     *
     * @param text   The raw message body.
     * @param sender The sender ID/number (may be empty string).
     * @return JSON: {@code {"verdict":"legit"|"suspicious"|"malicious","risk":0-100,"links":["..."],"signals":N}}
     */
    public static native String analyzeMessage(String text, String sender);

    /**
     * Extract URLs and bare domains from a message body.
     *
     * @param text The message body.
     * @return JSON array of URL strings.
     */
    public static native String extractUrls(String text);

    /**
     * Detailed scam classification (which rules matched, sender type, etc.).
     *
     * @param text   The message body.
     * @param sender The sender ID/number (may be empty string).
     * @return JSON object with full classify result.
     */
    public static native String classifyMessage(String text, String sender);

    /**
     * Quick verdict helper: returns "legit", "suspicious", or "malicious".
     * Returns "legit" if the native library is unavailable.
     */
    public static String quickVerdict(String text, String sender) {
        if (!AVAILABLE) return "legit";
        try {
            String json = analyzeMessage(text, sender == null ? "" : sender);
            if (json == null) return "legit";
            JSONObject obj = new JSONObject(json);
            return obj.optString("verdict", "legit");
        } catch (JSONException e) {
            return "legit";
        }
    }

    /**
     * Returns true if the message should trigger an immediate local alert
     * (suspicious or malicious verdict from local analysis).
     * Always returns false if the native library is unavailable.
     */
    public static boolean shouldAlertLocally(String text, String sender) {
        if (!AVAILABLE) return false;
        String v = quickVerdict(text, sender);
        return "suspicious".equals(v) || "malicious".equals(v);
    }
}
