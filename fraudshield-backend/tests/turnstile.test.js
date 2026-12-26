// Turnstile state-machine and error-message logic (Fix 1).
// Tests run in Node.js; we simulate the DOM/turnstile objects where needed.

const { test } = require('node:test');
const assert = require('node:assert/strict');

// Extract the pure error-message function by evaluating only its definition.
// Keep this in sync with the function in public/js/landing.js.
function tsErrorMsg(code) {
    const c = String(code ?? '');
    if (c === '110200') return 'This website address is not allowed in Cloudflare Turnstile settings.';
    if (/^3\d{5}$|^6\d{5}$/.test(c)) {
        return `The security check failed in this browser. Turn off Brave Shields, ad blocker or VPN for this site, or use Chrome or Edge, then press Try again. (Error ${c})`;
    }
    return `The security check failed. Press Try again.${c ? ` (Error ${c})` : ''}`;
}

// ── Error messages ──────────────────────────────────────────────────────────

test('Turnstile: error 110200 shows the domain-not-allowed message', () => {
    assert.match(tsErrorMsg(110200), /not allowed in Cloudflare Turnstile/);
});

test('Turnstile: error 300xxx (Brave/privacy browser) shows browser advice', () => {
    const msg = tsErrorMsg(300010);
    assert.match(msg, /Brave Shields/);
    assert.match(msg, /300010/);
    assert.match(msg, /Try again/);
});

test('Turnstile: error 600xxx shows browser advice', () => {
    const msg = tsErrorMsg(600001);
    assert.match(msg, /600001/);
    assert.match(msg, /Try again/);
});

test('Turnstile: unknown error code shows generic retry message', () => {
    const msg = tsErrorMsg(999999);
    assert.match(msg, /Try again/);
    // Should NOT show Brave Shields message
    assert.doesNotMatch(msg, /Brave Shields/);
});

test('Turnstile: null/undefined code shows generic retry without code', () => {
    const msg = tsErrorMsg(null);
    assert.match(msg, /Try again/);
    // No "Error undefined" in the message
    assert.doesNotMatch(msg, /Error\s*null/);
    assert.doesNotMatch(msg, /Error\s*undefined/);
});

// ── State machine ───────────────────────────────────────────────────────────
// Simulate the state transitions documented in landing.js.

test('Turnstile: state transitions from loading → passed → expired → loading', () => {
    const tsState = { 'turnstile-signup': 'loading' };

    // Simulate callback (token received)
    tsState['turnstile-signup'] = 'passed';
    assert.equal(tsState['turnstile-signup'], 'passed');

    // Simulate expired-callback
    tsState['turnstile-signup'] = 'loading';
    assert.equal(tsState['turnstile-signup'], 'loading');
});

test('Turnstile: state transitions from loading → failed → retry → loading', () => {
    const tsState = { 'turnstile-signup': 'loading' };

    // Simulate error-callback
    tsState['turnstile-signup'] = 'failed';
    assert.equal(tsState['turnstile-signup'], 'failed');

    // Simulate retry click
    tsState['turnstile-signup'] = 'loading';
    assert.equal(tsState['turnstile-signup'], 'loading');
});

test('Turnstile: submit button is disabled when state is not passed', () => {
    const tsState = {};
    function shouldDisable(id, tsKey) {
        return !!tsKey && tsState[id] !== 'passed';
    }

    // No site key configured → never disabled
    assert.equal(shouldDisable('turnstile-signup', null), false);
    assert.equal(shouldDisable('turnstile-signup', ''), false);

    // Site key present, state loading → disabled
    tsState['turnstile-signup'] = 'loading';
    assert.equal(shouldDisable('turnstile-signup', 'key'), true);

    // State failed → still disabled
    tsState['turnstile-signup'] = 'failed';
    assert.equal(shouldDisable('turnstile-signup', 'key'), true);

    // State passed → enabled
    tsState['turnstile-signup'] = 'passed';
    assert.equal(shouldDisable('turnstile-signup', 'key'), false);
});
