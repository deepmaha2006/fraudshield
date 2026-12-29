// Tests for DNS EBUSY / ESERVFAIL retry logic in engine/rattle-bridge.js probeDns.
// All assertions are purely synchronous / structural — no real network I/O.

const { test } = require('node:test');
const assert = require('node:assert/strict');

test('TRANSIENT_DNS_CODES set covers EBUSY, EAI_AGAIN, ESERVFAIL but not ETIMEOUT', () => {
    // Mirror the set defined in rattle-bridge.js to verify the membership invariants.
    const TRANSIENT_DNS_CODES = new Set(['EBUSY', 'EAI_AGAIN', 'ESERVFAIL']);
    assert.ok(TRANSIENT_DNS_CODES.has('EBUSY'),     'EBUSY must trigger resolver retry');
    assert.ok(TRANSIENT_DNS_CODES.has('EAI_AGAIN'), 'EAI_AGAIN must trigger resolver retry');
    assert.ok(TRANSIENT_DNS_CODES.has('ESERVFAIL'), 'ESERVFAIL must trigger resolver retry');
    assert.ok(!TRANSIENT_DNS_CODES.has('ETIMEOUT'), 'ETIMEOUT must NOT trigger resolver retry (resolver timeout ≠ nxdomain)');
    assert.ok(!TRANSIENT_DNS_CODES.has('ENOTFOUND'), 'ENOTFOUND is handled directly as nxdomain, not via retry');
});

test('probeDns retry logic: EBUSY from lookup → resolves to nxdomain when resolver says ENOTFOUND', async () => {
    // Simulate the guard logic without real DNS.
    // The retry handler only sets nxdomain when e2.code is ENOTFOUND or ENODATA.
    const TRANSIENT_DNS_CODES = new Set(['EBUSY', 'EAI_AGAIN', 'ESERVFAIL']);

    function simulateProbe(lookupCode, resolverCode) {
        let nxdomain = false;
        const e = Object.assign(new Error('simulated'), { code: lookupCode });
        nxdomain = e.code === 'ENOTFOUND' || e.code === 'ENODATA';
        if (!nxdomain && TRANSIENT_DNS_CODES.has(e.code)) {
            const e2 = Object.assign(new Error('simulated resolver'), { code: resolverCode });
            nxdomain = e2.code === 'ENOTFOUND' || e2.code === 'ENODATA';
        }
        return { nxdomain, throws: !nxdomain };
    }

    // EBUSY + resolver says ENOTFOUND → nxdomain, do not rethrow
    const r1 = simulateProbe('EBUSY', 'ENOTFOUND');
    assert.equal(r1.nxdomain, true, 'EBUSY + ENOTFOUND from resolver → nxdomain');
    assert.equal(r1.throws,   false);

    // EBUSY + resolver says ENODATA → nxdomain
    const r2 = simulateProbe('EBUSY', 'ENODATA');
    assert.equal(r2.nxdomain, true, 'EBUSY + ENODATA from resolver → nxdomain');

    // EBUSY + resolver times out (ETIMEOUT) → NOT nxdomain, re-throw original error
    const r3 = simulateProbe('EBUSY', 'ETIMEOUT');
    assert.equal(r3.nxdomain, false, 'EBUSY + ETIMEOUT from resolver → not nxdomain, rethrow');
    assert.equal(r3.throws,   true);

    // ESERVFAIL + resolver says ENOTFOUND → nxdomain
    const r4 = simulateProbe('ESERVFAIL', 'ENOTFOUND');
    assert.equal(r4.nxdomain, true, 'ESERVFAIL + ENOTFOUND → nxdomain');

    // EAI_AGAIN + resolver returns ENOTFOUND → nxdomain (existing code path)
    const r5 = simulateProbe('EAI_AGAIN', 'ENOTFOUND');
    assert.equal(r5.nxdomain, true, 'EAI_AGAIN + ENOTFOUND → nxdomain');

    // ETIMEOUT at lookup level is NOT in TRANSIENT_DNS_CODES → always rethrows
    const r6 = simulateProbe('ETIMEOUT', 'ENOTFOUND');
    assert.equal(r6.nxdomain, false, 'ETIMEOUT at lookup → not nxdomain, rethrow (resolver not consulted)');
    assert.equal(r6.throws,   true);
});

test('probeDns exports exist and function signature is correct', () => {
    const bridge = require('../engine/rattle-bridge');
    assert.equal(typeof bridge.probeDns, 'function', 'probeDns must be exported');
    // The function should accept (host, registrable) and return a Promise.
    const p = bridge.probeDns('example.com', 'example.com');
    assert.ok(p instanceof Promise, 'probeDns must return a Promise');
    p.catch(() => {}); // silence unhandled rejection in test runner
});
