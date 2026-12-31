package com.smailert.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import java.util.LinkedHashMap;
import java.util.Map;

/** Called by the system for each new SMS. Long messages arrive in parts and are joined first. */
public class SmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(i.getAction()) || !Store.paired(c) || !Store.wantsSms(c)) return;
        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(i);
        if (parts == null) return;
        Map<String, StringBuilder> bySender = new LinkedHashMap<String, StringBuilder>();
        for (SmsMessage m : parts) {
            if (m == null || m.getDisplayMessageBody() == null) continue;
            String from = m.getDisplayOriginatingAddress() == null ? "unknown" : m.getDisplayOriginatingAddress();
            if (!bySender.containsKey(from)) bySender.put(from, new StringBuilder());
            bySender.get(from).append(m.getDisplayMessageBody());
        }
        for (Map.Entry<String, StringBuilder> e : bySender.entrySet()) {
            String body = e.getValue().toString().trim();
            if (body.isEmpty() || Site.isCodeOnly(body)) continue; // a plain OTP stays on the phone
            String sender = e.getKey();
            if (Store.claim(c, Site.key(sender, body))) {
                // Offline pre-screen: show an immediate local alert for obvious scams
                // while the server verdict is fetched in the background.
                if (SmailertNative.shouldAlertLocally(body, sender)) {
                    Alerts.showLocalPrescreen(c, sender, AlertJob.cut(Site.hideCodes(body)));
                }
                AlertJob.sendSms(c, sender, AlertJob.cut(Site.hideCodes(body)), System.currentTimeMillis());
            }
        }
    }
}
