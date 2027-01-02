// Turnstile state-machine and error-message logic (Fix 1).
// Tests run in Node.js; we simulate the DOM/turnstile objects where needed.

const { test } = require('node:test');
const assert = require('node:assert/strict');

const vm = require('node:vm');
const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/js/turnstile.js'), 'utf8');
/** The real file, with a small stand-in for the page and for Cloudflare. */
function browser({ key = 'site-key', scriptWorks = true } = {}) {
    const el = tag => ({ tag, cls: new Set(), kids: [], listeners: {}, setAttribute() {}, remove() {}, append(...k) { this.kids.push(...k); }, replaceChildren(...k) { this.kids = k; },
        addEventListener(t, f) { this.listeners[t] = f; }, classList: { add() {}, toggle() {} } });
    const log = { resets: 0 }, window = {};
    const ctx = vm.createContext({ window, URL, Promise, setTimeout, clearTimeout, fetch: async () => ({ ok: true, json: async () => ({ turnstileSiteKey: key }) }),
        document: { createElement: el, head: { append(s) { setTimeout(() => {
            if (!scriptWorks) return s.onerror();
            window.turnstile = { render: (slot, o) => { log.o = o; return 'w1'; }, reset: () => { log.resets++; } };
            window._onTurnstileLoad();
        }, 1); } } } });
    vm.runInContext(source, ctx);
    return { api: window.SmTurnstile, log, box: el('div') };
}
const tsErrorMsg = browser().api.errorText;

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

// ── Behaviour ───────────────────────────────────────────────────────────────

test('Turnstile: an early press waits for the answer, and a used answer is replaced', async () => {
    const { api, log, box } = browser(), check = api.mount(box), early = check.token();
    await new Promise(r => setTimeout(r, 20));
    log.o.callback('answer-1');
    assert.equal(await early, 'answer-1');
    check.reset();
    assert.equal(log.resets, 1);
    const again = check.token();
    log.o.callback('answer-2');
    assert.equal(await again, 'answer-2');
});

test('Turnstile: a blocked script and a refused check say what to do', async () => {
    const blocked = browser({ scriptWorks: false });
    await assert.rejects(blocked.api.mount(blocked.box).token(), /ad blocker/);
    const refused = browser(), check = refused.api.mount(refused.box), t = check.token();
    await new Promise(r => setTimeout(r, 20));
    refused.log.o['error-callback'](300010);
    await assert.rejects(t, /Brave Shields/);
});

test('Turnstile: without a site key the forms work without it', async () => {
    const { api, box } = browser({ key: null });
    assert.equal(await api.mount(box).token(), null);
});
