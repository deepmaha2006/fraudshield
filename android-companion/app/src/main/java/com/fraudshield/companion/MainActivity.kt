package com.fraudshield.companion

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import kotlin.concurrent.thread

/** Setup screen: QR/code pairing, manual token entry, permissions, status, and test message. */
class MainActivity : Activity() {

    private lateinit var pairCodeInput: EditText
    private lateinit var serverForPair: EditText
    private lateinit var pairBtn: Button
    private lateinit var server: EditText
    private lateinit var token: EditText
    private lateinit var status: TextView
    private lateinit var consentNotice: TextView
    private lateinit var restrictedNote: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        pairCodeInput = findViewById(R.id.pair_code_input)
        serverForPair = findViewById(R.id.server_for_pair)
        pairBtn = findViewById(R.id.pair_btn)
        server = findViewById(R.id.server)
        token = findViewById(R.id.token)
        status = findViewById(R.id.status)
        consentNotice = findViewById(R.id.consent_notice)
        restrictedNote = findViewById(R.id.restricted_settings_note)

        server.setText(Api.serverUrl(this))
        token.setText(Api.token(this))

        pairBtn.setOnClickListener {
            val code = pairCodeInput.text.toString().trim().uppercase()
            val srv = serverForPair.text.toString().trim().ifEmpty { "https://fraudshield.app" }
            if (code.length != 8) { refreshStatus("✗ Enter the 8-letter code from the FraudShield Integrations page."); return@setOnClickListener }
            if (!Api.isAllowedServer(srv)) { refreshStatus("✗ Use an https:// server URL."); return@setOnClickListener }
            showConsentAndPair(srv, code)
        }

        findViewById<Button>(R.id.save).setOnClickListener {
            if (!Api.isAllowedServer(server.text.toString().trim())) {
                refreshStatus("✗ Use the https:// server URL (http:// is only allowed in debug builds)")
                return@setOnClickListener
            }
            Api.save(this, server.text.toString(), token.text.toString())
            requestSmsPermission()
            testConnection()
        }

        // Deep link: fraudshield://pair/<CODE>
        intent?.data?.also { uri ->
            if (uri.scheme == "fraudshield" && uri.host == "pair") {
                val code = uri.lastPathSegment ?: ""
                if (code.length == 8) pairCodeInput.setText(code)
            }
        }

        findViewById<Button>(R.id.test_sms).setOnClickListener { sendSample() }
        refreshStatus()
    }

    override fun onResume() {
        super.onResume()
        refreshStatus()
    }

    private fun showConsentAndPair(srv: String, code: String) {
        consentNotice.visibility = View.VISIBLE
        AlertDialog.Builder(this)
            .setTitle("Allow FraudShield to read SMS?")
            .setMessage("FraudShield will read incoming SMS messages and send their text to FraudShield servers to check for scam links. OTP codes without links are skipped. The text is never stored after analysis.\n\nTap Allow to continue.")
            .setPositiveButton("Allow") { _, _ ->
                pairBtn.isEnabled = false
                pairBtn.text = "Pairing…"
                refreshStatus("… pairing with server")
                thread {
                    val msg = runCatching { Api.pairWithCode(this, srv, code, "Android phone") }
                        .fold(
                            { r -> "✓ Paired as \"${r.optString("name")}\" — granting permissions now" },
                            { e -> "✗ ${e.message}" }
                        )
                    runOnUiThread {
                        refreshStatus(msg)
                        pairBtn.isEnabled = true
                        pairBtn.text = "Pair with code"
                        if (msg.startsWith("✓")) {
                            server.setText(Api.serverUrl(this))
                            token.setText(Api.token(this))
                            requestSmsPermission()
                        }
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun requestSmsPermission() {
        val wanted = buildList {
            add(Manifest.permission.RECEIVE_SMS)
            if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        }.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (wanted.isNotEmpty()) requestPermissions(wanted.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        val smsIdx = permissions.indexOf(Manifest.permission.RECEIVE_SMS)
        if (smsIdx >= 0 && grantResults[smsIdx] == PackageManager.PERMISSION_DENIED) {
            // On Android 15+ this may be a restricted settings block.
            if (Build.VERSION.SDK_INT >= 35) restrictedNote.visibility = View.VISIBLE
        }
        refreshStatus()
    }

    private fun refreshStatus(extra: String? = null) {
        val sms = checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
        val lines = mutableListOf(
            if (Api.isConfigured(this)) "✓ Paired with ${Api.serverUrl(this)}" else "✗ Not paired — scan QR code or enter code above",
            if (sms) "✓ SMS permission granted" else "✗ SMS permission missing",
        )
        if (extra != null) lines += extra
        status.text = lines.joinToString("\n")
    }

    private fun testConnection() {
        refreshStatus("… testing connection")
        thread {
            val msg = runCatching { Api.ping(this) }
                .fold({ "✓ Server reachable — device \"${it.optString("device")}\" is live in the console" }, { "✗ ${it.message}" })
            runOnUiThread { refreshStatus(msg) }
        }
    }

    private fun sendSample() {
        if (!Api.isConfigured(this)) return refreshStatus("✗ Save the pairing first")
        refreshStatus("… sending a test message")
        thread {
            val msg = runCatching {
                Api.submitSms(this, "FS-TEST", "TEST: Your account will be blocked today. Verify KYC at http://example.com/verify", System.currentTimeMillis())
            }.fold({ "✓ Test analysed: ${it.optString("verdict")} (${it.optInt("risk")}/100) — check the console feed" }, { "✗ ${it.message}" })
            runOnUiThread { refreshStatus(msg) }
        }
    }
}
