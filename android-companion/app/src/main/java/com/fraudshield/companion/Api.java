package com.fraudshield.companion;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONException;
import org.json.JSONObject;

/** The calls that the phone makes on its own, with its device token. Blocking: never call from the main thread. */
final class Api {
    private Api() { }

    static final class ApiException extends IOException {
        final int code;
        ApiException(int code, String message) { super(message); this.code = code; }
        /** 401 means that the phone was removed in the console. Other 4xx answers will not change either. */
        boolean permanent() { return code >= 400 && code < 500 && code != 429 && code != 408; }
    }

    static JSONObject sendSms(String server, String token, String sender, String body, long receivedAt, boolean older) throws IOException, JSONException {
        return call(server, token, "POST", "/api/ingest/sms", new JSONObject().put("sender", sender).put("body", body).put("receivedAt", receivedAt).put("history", older));
    }

    /** New warnings since `after`. A negative `after` only asks where to start. The server checks Gmail first. */
    static JSONObject alerts(String server, String token, long after) throws IOException, JSONException {
        return call(server, token, "GET", "/api/ingest/alerts" + (after >= 0 ? "?after=" + after : ""), null);
    }

    private static JSONObject call(String server, String token, String method, String path, JSONObject body) throws IOException, JSONException {
        HttpURLConnection c = (HttpURLConnection) new URL(server + path).openConnection();
        try {
            c.setRequestMethod(method);
            c.setConnectTimeout(15000);
            c.setReadTimeout(60000); // the server opens every link before it answers
            c.setInstanceFollowRedirects(false); // the token must not travel to another address
            c.setRequestProperty("Authorization", "Device " + token);
            c.setRequestProperty("Accept", "application/json");
            if (body != null) {
                byte[] b = body.toString().getBytes("UTF-8");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(b.length);
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                OutputStream o = c.getOutputStream();
                try { o.write(b); } finally { o.close(); }
            }
            int code = c.getResponseCode();
            String text = read(code < 400 ? c.getInputStream() : c.getErrorStream());
            JSONObject json;
            try { json = new JSONObject(text); } catch (JSONException e) { json = null; }
            if (code != 200 || json == null) throw new ApiException(code == 200 ? 502 : code, json == null ? "HTTP " + code : json.optString("message", "HTTP " + code));
            return json;
        } finally {
            c.disconnect();
        }
    }

    static String read(InputStream in) throws IOException {
        return in == null ? "" : new String(bytes(in, 1 << 20), "UTF-8");
    }

    /** Reads at most `max` bytes, then stops with an error. */
    static byte[] bytes(InputStream in, int max) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) {
                if (out.size() + n > max) throw new IOException("Too large");
                out.write(buf, 0, n);
            }
            return out.toByteArray();
        } finally {
            in.close();
        }
    }
}
