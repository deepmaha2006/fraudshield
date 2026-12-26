package com.fraudshield.companion

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import androidx.work.Constraints
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf

/**
 * Fires for every incoming SMS. Multipart messages arrive as several PDUs and are
 * joined per sender, then handed to WorkManager so the upload survives the
 * receiver's short execution window and waits for connectivity if needed.
 *
 * OTP-only messages (messages that contain a short code but NO clickable link) are
 * skipped: they carry no phishing risk and their plain-text digits should not leave
 * the device unnecessarily. A link anywhere in the body disables this filter so
 * "Your OTP is 123456 — verify at http://..." messages are still scanned.
 */
class SmsReceiver : BroadcastReceiver() {

    companion object {
        // Matches 4-to-10-digit OTP / PIN codes.
        private val OTP_PATTERN = Regex("""(?:otp|pin|code|password|passcode|verification)[^\d]{0,30}(\d{4,10})""", RegexOption.IGNORE_CASE)
        // A clickable link anywhere in the message.
        private val LINK_PATTERN = Regex("""https?://\S+|bit\.ly/\S+|tinyurl\.com/\S+""", RegexOption.IGNORE_CASE)

        /** Returns true when the body contains an OTP token but NO link. */
        fun isOtpOnly(body: String): Boolean = OTP_PATTERN.containsMatchIn(body) && !LINK_PATTERN.containsMatchIn(body)
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!Api.isConfigured(context)) return

        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        parts.groupBy { it.displayOriginatingAddress ?: "unknown" }.forEach { (sender, messages) ->
            val body = messages.joinToString("") { it.displayMessageBody ?: "" }
            if (body.isBlank()) return@forEach
            if (isOtpOnly(body)) return@forEach  // skip OTP-only: no phishing risk, no link

            val work = OneTimeWorkRequestBuilder<ForwardWorker>()
                .setInputData(workDataOf(
                    ForwardWorker.KEY_SENDER to sender,
                    ForwardWorker.KEY_BODY to body,
                    ForwardWorker.KEY_TIME to (messages.first().timestampMillis),
                ))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(context).enqueue(work)
        }
    }
}
