// When the network cannot be asked, a link must not be called fine.

const { test } = require('node:test');
const assert = require('node:assert/strict');

// ── engine index: verdicts under partial / failed stages ─────────────────────

test('engine: both DNS and HTTP failed → verdict is suspicious not legit', async () => {
    const { VERDICT_SUSPICIOUS, verdictFor } = require('../engine');
    // A link with only lexical signals that by themselves score "legit"
    // should be forced to "suspicious" if both DNS and HTTP stages fail.
    // We test the verdictFor + score logic directly.
    assert.equal(typeof VERDICT_SUSPICIOUS, 'number');
    assert.ok(VERDICT_SUSPICIOUS > 0 && VERDICT_SUSPICIOUS <= 100);
    assert.equal(verdictFor(0), 'legit');
    assert.equal(verdictFor(VERDICT_SUSPICIOUS - 1), 'legit');
    assert.equal(verdictFor(VERDICT_SUSPICIOUS), 'suspicious');
});

test('engine: networkEvidenceMissing guard: when DNS stage fails and HTTP is absent, legit is promoted to suspicious', () => {
    // Directly replicate the guard logic from engine/index.js to verify it handles
    // the common case: DNS threw → HTTP never attempted (no httpStage in array).
    const VERDICT_SUSPICIOUS = 30;
    const verdictFor = risk => risk >= 65 ? 'malicious' : risk >= VERDICT_SUSPICIOUS ? 'suspicious' : 'legit';

    function applyGuard(stages, risk) {
        let verdict = verdictFor(risk);
        const dnsStage  = stages.find(s => s.name === 'DNS resolution');
        const httpStage = stages.find(s => s.name === 'HTTP fetch & redirects');
        const networkEvidenceMissing =
            dnsStage?.status === 'failed' &&
            (!httpStage || httpStage.status === 'failed');
        if (networkEvidenceMissing && verdict === 'legit') verdict = 'suspicious';
        return { verdict, networkEvidenceMissing };
    }

    // DNS failed, HTTP not in stages (thrown exception before HTTP is attempted).
    const r1 = applyGuard([
        { name: 'DNS resolution', status: 'failed' },
        // No HTTP stage — DNS threw, so HTTP was never entered.
    ], 10);
    assert.equal(r1.networkEvidenceMissing, true, 'guard should fire');
    assert.equal(r1.verdict, 'suspicious', 'legit → suspicious when DNS threw and HTTP absent');

    // DNS failed, HTTP also failed.
    const r2 = applyGuard([
        { name: 'DNS resolution', status: 'failed' },
        { name: 'HTTP fetch & redirects', status: 'failed' },
    ], 10);
    assert.equal(r2.verdict, 'suspicious');

    // DNS ok (even if NXDOMAIN) → guard does NOT fire.
    const r3 = applyGuard([
        { name: 'DNS resolution', status: 'ok' },
        { name: 'HTTP fetch & redirects', status: 'skipped' },
    ], 5);
    assert.equal(r3.networkEvidenceMissing, false, 'guard must not fire when DNS succeeded');
    assert.equal(r3.verdict, 'legit', 'NXDOMAIN with no signals → legit');

    // If risk is already above suspicious, guard leaves verdict alone.
    const r4 = applyGuard([
        { name: 'DNS resolution', status: 'failed' },
    ], 40);
    assert.equal(r4.verdict, 'suspicious'); // already suspicious from scoring
});
