// lib/detections.js — persist a detection, push it live, alert on high risk.

const { run, get } = require('../db');
const { publish } = require('./realtime');
const { applyKnowledge } = require('./knowledge');
const { describe, snippet } = require('../engine/plain');
const { labelOf } = require('../engine/scams');
const { sendHighRiskAlert } = require('../mailer');
const { log } = require('./logger');
const config = require('./config');

const ALERT_THRESHOLD = 65;

function toRow(d) {
    return {
        id: d.id,
        source: d.source,
        kind: d.kind,
        sender: d.sender,
        subject: d.subject,
        target: d.target,
        risk: d.risk,
        verdict: d.verdict,
        confidence: d.confidence,
        summary: d.summary,
        status: d.status,
        created_at: d.created_at,
        snippet: d.snippet ?? null,
        category: d.category ?? null,
        scam_type: d.scam_type ?? null,
        answer: d.answer ?? null,
        label: labelOf(d.category, d.scam_type),
    };
}

/**
 * @param {number} userId
 * @param {object} opts { source, sender, subject, target, report }
 */
async function recordDetection(userId, { source, sender = null, subject = null, target, report, history = false }) {
    // Older mail and SMS that the user asked to have checked: recorded, but never rings or sends an e-mail.
    if (history) report.history = true;
    await applyKnowledge(userId, report);
    report.about = describe(report, { sender, subject });
    const { lastID } = await run(
        `INSERT INTO detections (user_id, source, kind, sender, subject, target, risk, verdict, confidence, summary, report, snippet, category, scam_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, source, report.kind, sender, subject, String(target).slice(0, 1000), report.risk, report.verdict,
            report.confidence ?? null, report.summary ?? null, JSON.stringify(report),
            snippet(report, { subject }), report.about.type.id, report.about.scam?.id ?? null]);

    const row = await get('SELECT * FROM detections WHERE id = ?', [lastID]);
    publish(userId, 'detection', toRow(row));

    if (report.risk >= ALERT_THRESHOLD && !history) {
        const alert = get('SELECT full_name, email, email_high_risk_enabled, email_verified_at FROM users WHERE id = ?', [userId])
            .then(user => {
                // Only verified addresses: otherwise anyone could register a victim's address and
                // use FraudShield to mail them.
                if (user && user.email_high_risk_enabled && user.email_verified_at) return sendHighRiskAlert(user, row, report);
            })
            .catch(err => log.error('alert.failed', { uid: userId, message: err.message }));
        // A serverless instance is frozen once the response is sent, so the mail has to leave before that.
        if (config.serverless) await alert;
    }
    return row;
}

module.exports = { recordDetection, toRow, ALERT_THRESHOLD };
