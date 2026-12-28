package com.fraudshield.companion;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;

/** Notifications. Malicious ones ring and pop up, suspicious ones arrive quietly. */
final class Alerts {
    private Alerts() { }

    private static final String LOUD = "scam", QUIET = "suspicious";

    static void createChannels(Context c) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel a = new NotificationChannel(LOUD, "Scam alerts", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("A message or e-mail that is dangerous");
        a.enableVibration(true);
        NotificationChannel b = new NotificationChannel(QUIET, "Suspicious messages", NotificationManager.IMPORTANCE_LOW);
        b.setDescription("A message or e-mail that needs a second look");
        m.createNotificationChannel(a);
        m.createNotificationChannel(b);
    }

    static void show(Context c, long id, String source, String from, JSONObject d) {
        String verdict = d.optString("verdict");
        if ((!verdict.equals("malicious") && !verdict.equals("suspicious")) || !Store.canNotify(c)) return;
        createChannels(c);
        boolean bad = verdict.equals("malicious");
        String scam = d.isNull("scam") ? "" : d.optString("scam");
        String title = (bad ? "Likely scam" : "Be careful") + (scam.isEmpty() ? "" : ": " + scam);
        String why = (source.equals("gmail") ? "E-mail" : "SMS") + (from.isEmpty() ? "" : " from " + from) + ". Tap to see why.";
        String advice = bad ? "Do not open links, reply, call back or share an OTP." : "Check who sent it before you open anything.";
        Intent open = new Intent(c, MainActivity.class).setAction("com.fraudshield.OPEN").putExtra(MainActivity.PAGE, "/detections.html" + (id > 0 ? "?open=" + id : ""))
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        post(c, "d" + id, bad ? LOUD : QUIET, title, why, why + "\n\n" + advice, bad, open);
    }

    /** One quiet line when the look back through older messages is done. */
    static void olderDone(Context c, int done, int bad) {
        if (!Store.canNotify(c)) return;
        createChannels(c);
        Intent open = new Intent(c, MainActivity.class).setAction("com.fraudshield.OPEN").putExtra(MainActivity.PAGE, "/detections.html");
        String text = bad == 0 ? "None of them looks dangerous." : bad + (bad == 1 ? " looks" : " look") + " dangerous. Tap to see them.";
        post(c, "older", QUIET, done + " older SMS checked", text, text, bad > 0, open);
    }

    private static void post(Context c, String tag, String channel, String title, String line, String text, boolean bad, Intent open) {
        Notification n = new Notification.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_alert)
            .setColor(bad ? 0xFFFF4B14 : 0xFF1A1AE6)
            .setContentTitle(title)
            .setContentText(line)
            .setStyle(new Notification.BigTextStyle().bigText(text))
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, tag.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .build();
        // Same tag, same notification: the SMS answer and the regular check do not ring twice.
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(tag, 1, n);
    }
}
