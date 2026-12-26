# FraudShield — Rust Engine ADRs

Branch: `rust-engine`  
Status: pre-port — waiting for user go-ahead  
Last updated: 2026-12-26

---

## ADR-001: Scope — pure-logic subset only
Status: accepted  
Context: The detection engine has three layers: (1) pure logic — URL/text scoring; (2) network
I/O — DNS probing, TLS inspection, HTTP fetching, redirect chains; (3) security boundary —
SSRF/netguard. Porting network code to Rust would require async runtimes and DNS/TLS crates
with no measurable benefit over Node.js's already-fast libuv. Porting netguard would move a
security-critical SSRF guard out of JS where it is well-tested.  
Decision: Port ONLY these pure-logic units:

| File | Functions ported | Lines |
|---|---|---|
| `engine/lexical.js` | `analyseLexical(url)` and all helpers (shannonEntropy, scriptOf, normaliseUrl, numericHostToIp) | ~175 |
| `engine/content.js` | `analyseContent(html, pageUrl)` and helpers (brandKey, attr, formSignals, obfuscation, linkSignals) | ~145 |
| `engine/index.js` | `scoreSignals`, `verdictFor`, `summarise`, `languageSignals`, `emailHeaderSignals` | ~100 |

Keep in Node.js permanently:
- `engine/probe.js` — DNS, HTTP, TLS, redirect chains
- `engine/rdap.js` — RDAP HTTP calls
- `engine/netguard.js` — SSRF / private-address guard (security boundary)
- `engine/index.js` orchestration — `analyzeUrl`, `analyzeMessage`, `extractUrls`, `extractAnchors`
- `engine/index.js` probe signal converters — `dnsSignals`, `tlsSignals`, `httpSignals`

Consequences: Verifiable, bounded scope (~420 lines). Network, security controls and async
coordination stay in proven JS. The Rust binary provides 3 exported N-API functions:
`lexical(urlString)`, `content(html, pageUrl)`, `score(signalsJson)`.

---

## ADR-002: Bridge — napi-rs N-API bindings
Status: accepted  
Context: The app runs on Node.js (Vercel serverless). Two bridge options: (a) N-API — Rust
compiled to a `.node` native addon; (b) child process / WASM — higher overhead.  
Decision: Use `napi-rs` with `@napi-rs/cli`. The JS side requires the compiled `.node` file and
calls exports exactly like JS functions. The public API of `engine/` does not change for callers.  
Consequences: The `.node` binary is platform-specific (see ADR-003). Rust panics are caught at
the N-API boundary (napi-rs default) and become JS `Error` objects — they never crash Node.

---

## ADR-003: Cross-platform build — GitHub Actions produces Linux x64 binary
Status: accepted  
Context: Dev machine is Windows; Vercel runs Linux x64. A `.node` built on Windows cannot load
on Linux.  
Decision:
1. `.github/workflows/build-rust-engine.yml` — triggered on push to `rust-engine`. Runs on
   `ubuntu-latest`, builds with `napi build --release --platform`. Output:
   `engine-native/fraudshield-engine.linux-x64-gnu.node`.
2. The built binary is committed to `engine-native/` tracked in git (small, < 2 MB).
   Marked `binary` in `.gitattributes`.
3. `vercel.json` `includeFiles` already covers `fraudshield-backend/**` — no Vercel change needed.
4. Local development on Windows: use `ENGINE=js` to bypass the native binary entirely.
   The JS wrapper tries to load native first; if `require` fails it logs a warning and continues.  
Consequences: CI must rebuild the binary whenever `src/` changes. The workflow enforces this by
running `cargo test` and `napi build` on every push to `rust-engine`.

---

## ADR-004: Fallback strategy — JS engine survives native binary failure
Status: accepted  
Context: Native binaries can fail to load (wrong platform, ABI mismatch, Vercel bundle issue).  
Decision: JS wrapper pattern:
```js
let _native = null;
if (process.env.ENGINE !== 'js') {
    try { _native = require('../engine-native/fraudshield-engine.linux-x64-gnu.node'); }
    catch (e) { log.warn('rust-engine.load_failed', { message: e.message }); }
}
// In each call: const result = _native ? _native.lexical(url) : jsLexical(url);
```
`ENGINE=js` forces JS always (Windows dev, debugging, rollback).  
Consequences: Every scan produces correct results even if the binary is absent.

---

## ADR-005: TLD crate — addr (confirmed by Q4 test)
Status: accepted  
Context: Q4 comparison ran tldts and addr against 23 domains: all Indian ccTLDs (.co.in,
.gov.in, .ac.in, .net.in, .org.in, .nic.in), GitHub Pages, vercel.app, raw IPs, IDN/Punycode
(.xn--h2brj9c = Devanagari India TLD), phishing domains (paypal.com.evil.xyz), and edge cases.  
Result: addr matches tldts on all 23 test domains. Full comparison:

| Input | tldts domain | addr domain | Match |
|---|---|---|---|
| example.co.in | example.co.in | example.co.in | ✅ |
| example.gov.in | example.gov.in | example.gov.in | ✅ |
| example.ac.in | example.ac.in | example.ac.in | ✅ |
| example.net.in | example.net.in | example.net.in | ✅ |
| example.org.in | example.org.in | example.org.in | ✅ |
| example.nic.in | example.nic.in | example.nic.in | ✅ |
| deepmaha2006.github.io | deepmaha2006.github.io (private) | deepmaha2006.github.io (private) | ✅ |
| 192.168.1.1 | null, isIp=true | null, isIp=true | ✅ |
| example.xn--h2brj9c | example.xn--h2brj9c (icann) | example.xn--h2brj9c (icann) | ✅ |
| paypal.com.evil.xyz | evil.xyz | evil.xyz | ✅ |
| secure-login.paypal.com.evil.co.in | evil.co.in | evil.co.in | ✅ |
| foo.bar.blogspot.com | bar.blogspot.com (private) | bar.blogspot.com (private) | ✅ |
| (all 23) | — | — | ✅ 23/23 |

Decision: Use `addr = "0.15"` + `psl` crate for ICANN/private distinction. This replaces
`tldts` exactly. Neither `psl` (npm) nor any other candidate needed to be tested.  
Consequences: `tldts` is not called from the Rust port at all.

---

## ADR-006: Regex crate — regex only (no fancy-regex needed for pure-logic scope)
Status: accepted  
Context: Regex audit of lexical.js, content.js, and the pure scoring functions in index.js:
- Lookahead (?) in pure-logic files: 0
- Lookbehind: 1 — at index.js:273, in `extractUrls()` which is NOT in scope (stays in JS)
- `\w`, `\d`, `\b` patterns: 17 in the ported files — these behave differently in Rust

Result: The `regex` crate is sufficient. `fancy-regex` is not needed for the ported scope.

Required treatment for every pattern with `\w`, `\d`, `\b` or `/i` flag:
1. `\d` → replace with `[0-9]` (JS `\d` without `u` flag is ASCII-only; Rust `\d` matches all Unicode digits by default)
2. `\b` → use `regex::RegexBuilder::new(r).unicode(false).build()` (Rust `\b` with Unicode matches Devanagari/Arabic word boundaries; JS `\b` without `u` does not)
3. `\w` → replace with `[A-Za-z0-9_]` (same reason)
4. `/i` → `.case_insensitive(true)` — safe for the ASCII patterns in these files

Dynamic regexes (content.js:13, in `attr()` function): pre-compiled at Rust startup using a
small cache of `OnceCell<Regex>` keyed on attribute name.  
Consequences: Every regex in the port must be audited line-by-line against its JS source before
recording. Test cases must include Devanagari digits (`०-९`), Turkish İ, and Kelvin K sign.

---

## ADR-007: Equivalence bar — semantic equality, ignore times/durations
Status: accepted  
Context: The scoring output feeds the browser console.  
Decision: `diff` and `gate` compare: `risk` (number), `verdict` (string), `confidence` (number),
`signals` (array, same elements in same order), all signal fields. Ignore: `duration_ms`,
`scanned_at`, any field ending in `_ms` or `_at`.  
Consequences: Signal order is part of the contract. A port that changes `risk` by 1 point fails.

---

## ADR-008: Input safety — size limit and backtracking guard
Status: accepted  
Decision:
- Reject input strings longer than 50 000 bytes at the N-API boundary (return a safe error
  result, never panic).
- Use regex `.size_limit()` and `.dfa_size_limit()` to bound DFA construction.
- No `unsafe` code in the ported crate.
- Panics caught at N-API boundary (napi-rs default) → JS `Error`, never crashes Node.

---

## ADR-009: Branch discipline
Status: accepted  
Decision: All Rust work on branch `rust-engine`. No merge to `main`, no production deploy, until
user explicitly approves after seeing gate results and benchmark.
