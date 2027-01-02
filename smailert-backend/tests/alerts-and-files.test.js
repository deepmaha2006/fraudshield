// The warning e-mail (Hindi and English) and files attached to e-mails.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { outbox } = require('./helpers');
const { sendHighRiskAlert } = require('../mailer');
const engine = require('../engine');
const { describe } = require('../engine/plain');
const RULES = require('../knowledge/scam-rules.json').rules;

const user = { full_name: 'Asha <b>Rao</b>', email: 'asha@example.test' };
async function alertFor(text, sender, extra = {}) {
    const report = await engine.analyzeMessage({ text, meta: { sender } });
    report.about = describe(report, { sender });
    await sendHighRiskAlert(user, { id: 7, source: 'sms', sender, risk: 88, target: 'x', snippet: text, ...extra }, report);
    return outbox.at(-1);
}

test('the warning is in English and Hindi, says what to do, and has no clickable scam link', async () => {
    const m = await alertFor('Install this New Year card https://ny-wish.invalid/a.apk now', '9876543210');
    for (const part of [m.html, m.text]) {
        assert.match(part, /Fake app file/);
        assert.match(part, /नकली ऐप फ़ाइल/);
        assert.match(part, /1930/);
        assert.match(part, /OTP, PIN, CVV or password/);
        assert.match(part, /OTP, PIN, CVV या पासवर्ड/);
        assert.ok(!part.includes('ny-wish.invalid'), 'the address is broken up');
        assert.match(part, /ny-wish\[\.\]invalid/);
        assert.match(part, /detections\.html\?open=7/);
        assert.ok(!/undefined|null|\[object/.test(part));
    }
    assert.deepEqual([...m.html.matchAll(/href="([^"]+)"/g)].map(x => /\/(detections|profile)\.html/.test(x[1])), [true, true]);
    assert.match(m.subject, /Fake app file.*धोखाधड़ी/);
    assert.equal(m.headers['X-Smailert-Alert'], '1');
});

test('text from the scammer cannot put markup or new headers into the warning', async () => {
    const m = await alertFor('x', '<img src=x onerror=alert(1)>\r\nBcc: a@b.c', { subject: '"><script>alert(1)</script>' });
    assert.ok(!/<script|<img|<b>Rao/.test(m.html));
    assert.ok(!/[\r\n]/.test(m.subject));
});

test('every scam has a Hindi name and explanation', () => {
    for (const r of RULES) for (const k of ['name', 'what']) assert.match(r.hi?.[k] || '', /[\u0900-\u097f]/, `${r.id} ${k}`);
});

test('dangerous attachments are recognised, ordinary ones are left alone', () => {
    const ids = files => engine.attachmentSignals(files).map(s => s.id);
    assert.deepEqual(ids([{ name: 'Happy New Year.apk' }]), ['file-app']);
    assert.deepEqual(ids([{ name: 'Invoice.pdf.js' }, { name: 'card.vhd' }]), ['file-program']);
    assert.ok(engine.attachmentSignals([{ name: 'Payment.svg', head: '<svg><script>x</script></svg>' }])[0].weight > 0.65);
    assert.ok(engine.attachmentSignals([{ name: 'logo.svg', head: '<svg><path/></svg>' }])[0].weight <= 0.3);
    assert.deepEqual(ids([{ name: 'bill.pdf' }, { name: 'photo.jpg' }, { name: 'sheet.xlsx' }, { name: 'meeting.ics' }, { name: '' }]), []);
    assert.deepEqual(ids(undefined), []);
});
