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
        String what = source.equals("gmail") ? "e-mail" : "SMS";
        String title = (bad ? "Scam " : "Suspicious ") + what + (from.isEmpty() ? "" : " from " + from);
        String why = "Risk " + d.optInt("risk") + "/100. " + d.optString("summary");
        String advice = bad ? "Do not open links, reply, call back or share an OTP." : "Check who sent it before you open anything.";
        Intent open = new Intent(c, MainActivity.class).setAction("com.fraudshield.OPEN").putExtra(MainActivity.PAGE, "/detections.html")
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Notification n = new Notification.Builder(c, bad ? LOUD : QUIET)
            .setSmallIcon(R.drawable.ic_alert)
            .setColor(bad ? 0xFFFF4B14 : 0xFF1A1AE6)
            .setContentTitle(title)
            .setContentText(why)
            .setStyle(new Notification.BigTextStyle().bigText(why + "\n\n" + advice))
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .build();
        // One notification for one detection, even when the SMS answer and the regular check both report it.
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify("d" + id, 1, n);
    }
}
