// mailer.js — alert and account e-mails.
// Content originates from attackers (subjects, senders, URLs), so every value
// is HTML-escaped and every URL is defanged so it cannot be clicked.

const nodemailer = require('nodemailer');
const config = require('./lib/config');
const { log } = require('./lib/logger');
const { scamById } = require('./engine/scams');

const ALERT_HEADER = 'X-Smailert-Alert';

// In-memory outbox for MAIL_TRANSPORT=memory (tests); never used in production.
const outbox = [];

function createTransport() {
    const m = config.mail;
    switch (m.transport) {
        case 'gmail':
            // Port 465, implicit TLS, certificate verified (nodemailer default).
            return nodemailer.createTransport({ service: 'gmail', auth: { user: m.gmailUser, pass: m.gmailPass }, tls: { minVersion: 'TLSv1.2' } });
        case 'smtp':
            return nodemailer.createTransport({
                host: m.smtpHost, port: m.smtpPort, secure: [465, 2465].includes(m.smtpPort), requireTLS: ![465, 2465].includes(m.smtpPort),
                auth: m.smtpUser ? { user: m.smtpUser, pass: m.smtpPass } : undefined,
                tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
            });
        case 'memory':
            return { sendMail: async msg => { outbox.push(msg); return { messageId: `memory-${outbox.length}` }; } };
        default:
            return null;
    }
}
const transporter = createTransport();
if (!config.isTest) {
    const m = config.mail;
    if (m.transport === 'gmail') log.info('mail.configured', { transport: 'gmail' });
    else if (m.transport === 'smtp') log.info('mail.configured', { transport: 'smtp', host: m.smtpHost, port: m.smtpPort, secure: [465, 2465].includes(m.smtpPort) });
    else log.warn('mail.not_configured', { transport: m.transport });
}
const fromAddress = () => `"Smailert Alerts" <${config.mail.from || 'no-reply@smailert.invalid'}>`;
// eslint-disable-next-line no-control-regex -- deliberately strips control characters (log/header injection defence)
const oneLine = s => String(s ?? '').replace(/[\r\n\u0000-\u001f]+/g, ' ').trim();

async function send(msg, kind) {
    if (!transporter) {
        log.warn('mail.not_sent', { kind, reason: 'no transport configured' });
        return false;
    }
    try {
        await transporter.sendMail({ from: fromAddress(), ...msg, subject: oneLine(msg.subject).slice(0, 200) });
        log.info('mail.sent', { kind });
        return true;
    } catch (error) {
        log.error('mail.failed', { kind, code: error.code, message: error.message });
        return false;
    }
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const WHERE = {
    gmail: ['in your Gmail', 'आपके Gmail में'], sms: ['in your SMS', 'आपके SMS में'],
    screenshot: ['in your screenshot', 'आपके स्क्रीनशॉट में'], manual: ['in what you checked', 'आपकी जाँच में'],
};
const DONT = [
    ['Do not open the link or the file, do not reply and do not call back.', 'लिंक या फ़ाइल न खोलें, जवाब न दें और कॉल न करें।'],
    ['Never tell anyone your OTP, PIN, CVV or password. No bank or office needs them.', 'OTP, PIN, CVV या पासवर्ड किसी को न बताएँ। किसी बैंक या दफ़्तर को इनकी ज़रूरत नहीं होती।'],
    ['Delete the message and block the sender.', 'संदेश हटा दें और भेजने वाले को ब्लॉक करें।'],
];

// Mail programs turn addresses into links by themselves. Broken up like this they cannot be clicked; full stops stay.
const breakLinks = s => String(s ?? '').replace(/http(s?):\/\//gi, 'hxxp$1://').replace(/(\S)\.(?=[\p{L}\p{N}])/gu, '$1[.]');

/** The warning, in English and Hindi, in words that anybody understands. No link of the scam can be clicked. */
async function sendHighRiskAlert(user, detection, report) {
    const scam = report.about?.scam && scamById(report.about.scam.id);
    const en = scam?.name || 'Dangerous message', hi = scam?.hi?.name || 'ख़तरनाक संदेश';
    const [whereEn, whereHi] = WHERE[detection.source] || WHERE.manual;
    const what = scam?.what || 'It shows several signs of a scam.', whatHi = scam?.hi?.what || 'इसमें धोखाधड़ी के कई संकेत मिले हैं।';
    const quote = breakLinks(oneLine(detection.subject || detection.snippet || detection.target)).slice(0, 160);
    const from = breakLinks(oneLine(detection.sender)).slice(0, 120);
    const why = (report.about?.why || []).slice(0, 3);
    const settings = `${config.publicBaseUrl}/profile.html`, open = `${config.publicBaseUrl}/detections.html?open=${Number(detection.id)}`;
    const name = oneLine(user.full_name).split(' ')[0];

    const part = (lang, hello, lead, about, steps, paid) => `
        <div lang="${lang}" style="padding:22px 24px 8px">
          <p style="margin:0 0 10px;font-size:16px">${esc(hello)}</p>
          <p style="margin:0 0 10px;font-size:18px;line-height:1.5"><b>${esc(lead)}</b></p>
          <p style="margin:0 0 14px;font-size:16px;line-height:1.6">${esc(about)}</p>
          <ol style="margin:0 0 14px;padding-left:22px;font-size:16px;line-height:1.65">${steps.map(t => `<li style="margin-bottom:4px">${esc(t)}</li>`).join('')}</ol>
          <p style="margin:0 0 12px;padding:12px 14px;background:#FFF3D6;border-left:4px solid #F5B544;font-size:16px;line-height:1.6">${esc(paid)}</p>
        </div>`;
    const html = `<!DOCTYPE html><html><body style="margin:0;padding:16px;background:#F1F2F6">
    <div style="max-width:600px;margin:auto;background:#fff;color:#0F1114;font-family:Arial,'Noto Sans Devanagari',sans-serif;border:1px solid #D5D8E2">
      <div style="background:#0F1114;color:#fff;padding:20px 24px">
        <div style="font-size:15px;color:#F5B544;font-weight:bold">Smailert</div>
        <div style="font-size:23px;line-height:1.3;font-weight:bold;margin-top:8px">Likely scam: ${esc(en)}</div>
        <div lang="hi" style="font-size:19px;line-height:1.45;margin-top:4px">धोखाधड़ी की चेतावनी: ${esc(hi)}</div>
      </div>
      <div style="padding:16px 24px;background:#FFE9E2;font-size:15px;line-height:1.6">
        ${from ? `<div>From / भेजने वाला: <b>${esc(from)}</b></div>` : ''}
        <div>Message / संदेश: <b>${esc(quote)}</b></div>
        <div>Risk / ख़तरा: <b>${Number(detection.risk)} / 100</b></div>
      </div>
      ${part('en', name ? `Hello ${name},` : 'Hello,', `We found a message ${whereEn} that is very likely a scam.`, what, DONT.map(d => d[0]), 'Already paid or shared something? Call your bank and the cyber crime helpline 1930 right away, or report it at cybercrime.gov.in.')}
      ${why.length ? `<div style="padding:0 24px 12px;font-size:15px;line-height:1.6">Why we warn you:<ul style="margin:4px 0 0;padding-left:20px">${why.map(w => `<li>${esc(breakLinks(w))}</li>`).join('')}</ul></div>` : ''}
      <div style="border-top:1px solid #D5D8E2"></div>
      ${part('hi', name ? `नमस्ते ${name},` : 'नमस्ते,', `हमें ${whereHi} एक संदेश मिला है। इसके धोखाधड़ी होने की पूरी आशंका है।`, whatHi, DONT.map(d => d[1]), 'पैसे भेज दिए या जानकारी दे दी? तुरंत अपने बैंक और साइबर क्राइम हेल्पलाइन 1930 पर कॉल करें, या cybercrime.gov.in पर शिकायत करें।')}
      <div style="padding:6px 24px 24px"><a href="${esc(open)}" style="display:inline-block;background:#0F1114;color:#fff;padding:13px 22px;font-size:16px;font-weight:bold;text-decoration:none">See details in Smailert / पूरी जानकारी देखें</a></div>
      <div style="background:#F1F2F6;color:#4A4F5C;font-size:13px;line-height:1.6;padding:14px 24px">Smailert never asks for your password, OTP or money. / Smailert कभी पासवर्ड, OTP या पैसे नहीं माँगता।<br>This is an automatic check and can be wrong. / यह जाँच अपने आप होती है और ग़लत भी हो सकती है।<br><a href="${esc(settings)}" style="color:#1A1AE6">Change or stop these e-mails / ये ई-मेल बदलें या बंद करें</a></div>
    </div></body></html>`;

    const text = [
        `SMAILERT: LIKELY SCAM (${en})`, from ? `From: ${from}` : null, `Message: ${quote}`, '',
        what, ...DONT.map((d, i) => `${i + 1}. ${d[0]}`), 'Already paid or shared something? Call your bank and 1930 right away.', '',
        `धोखाधड़ी की चेतावनी: ${hi}`, whatHi, ...DONT.map((d, i) => `${i + 1}. ${d[1]}`), 'पैसे भेज दिए या जानकारी दे दी? तुरंत अपने बैंक और 1930 पर कॉल करें।', '',
        `Details / जानकारी: ${open}`, `Stop these e-mails / ई-मेल बंद करें: ${settings}`,
    ].filter(l => l !== null).join('\n');

    return send({
        to: user.email,
        subject: `Scam warning: ${en} | धोखाधड़ी की चेतावनी`,
        html, text,
        headers: { [ALERT_HEADER]: '1' },
    }, 'alert');
}

/** Password reset link. The token is single-use, expires in 30 minutes and is never logged. */
async function sendPasswordReset(user, resetUrl) {
    const html = `
    <div style="max-width:560px;margin:auto;font-family:Arial,sans-serif;color:#0f172a">
      <h2 style="margin:0 0 12px">Reset your Smailert password</h2>
      <p>Hello ${esc(user.full_name || '')}, someone (hopefully you) asked to reset the password for this account.</p>
      <p><a href="${esc(resetUrl)}" style="display:inline-block;background:#0e7490;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Choose a new password</a></p>
      <p style="font-size:13px;color:#475569">The link works once and expires in 30 minutes. If you did not request it, ignore this e-mail — your password stays unchanged. Completing a reset signs out every active session.</p>
    </div>`;
    return send({
        to: user.email,
        subject: 'Reset your Smailert password',
        html,
        text: `Reset your Smailert password (valid 30 minutes, single use): ${resetUrl}\nIf you did not request this, ignore this e-mail.`,
        headers: { [ALERT_HEADER]: '1' },
    }, 'password_reset');
}

/** E-mail ownership confirmation. Single use, 24 hours. */
async function sendEmailVerification(user, verifyUrl) {
    const html = `
    <div style="max-width:560px;margin:auto;font-family:Arial,sans-serif;color:#0f172a">
      <h2 style="margin:0 0 12px">Confirm your e-mail for Smailert</h2>
      <p>Hello ${esc(user.full_name || '')}, confirm this address to receive high-risk alerts.</p>
      <p><a href="${esc(verifyUrl)}" style="display:inline-block;background:#0e7490;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Confirm e-mail address</a></p>
      <p style="font-size:13px;color:#475569">The link works once and expires in 24 hours. If you did not create a Smailert account, ignore this e-mail.</p>
    </div>`;
    return send({
        to: user.email,
        subject: 'Confirm your Smailert e-mail address',
        html,
        text: `Confirm your Smailert e-mail address (valid 24 hours, single use): ${verifyUrl}`,
        headers: { [ALERT_HEADER]: '1' },
    }, 'email_verification');
}

module.exports = { sendHighRiskAlert, sendPasswordReset, sendEmailVerification, ALERT_HEADER, outbox };
