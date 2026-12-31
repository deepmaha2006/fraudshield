// wasm-prescreen.js — offline message pre-screening via WebAssembly.
// Loaded on the analyzer page; exposes window.SmWasm for analyzer.js.
// Fails silently if the .wasm binary has not been built yet (CI builds it).
window.SmWasm = (() => {
    let _mod = null;
    let _loading = null;

    async function load() {
        if (_mod) return _mod;
        if (_loading) return _loading;
        _loading = (async () => {
            try {
                // wasm-pack --target web outputs an ES module; use dynamic import.
                const m = await import('/wasm/smailert.js');
                // init() fetches and compiles smailert_bg.wasm
                await m.default();
                _mod = m;
                return m;
            } catch {
                return null;
            }
        })();
        return _loading;
    }

    // Kick off loading immediately so the module is likely ready by the time the user submits.
    load();

    /**
     * Analyze a message locally (no network).
     * Returns {verdict, risk, links, signals} or null if wasm is unavailable.
     */
    async function analyzeMessage(text, sender) {
        const m = await load();
        if (!m) return null;
        try {
            return JSON.parse(m.analyzeMessage(text, sender ?? ''));
        } catch {
            return null;
        }
    }

    return { load, analyzeMessage };
})();
