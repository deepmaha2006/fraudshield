//! JS bindings for `engine/`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;

/// mimalloc: faster than the system allocator per call, and batches on all cores do not
/// serialize on it.
#[cfg(feature = "global-allocator")]
#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

pub mod utf16;

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unknown panic".into())
}

#[allow(dead_code)]
fn run<T>(f: impl FnOnce() -> Result<T, String>) -> napi::Result<T> {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(result) => result.map_err(napi::Error::from_reason),
        Err(payload) => Err(napi::Error::from_reason(format!(
            "Rust panic: {}",
            panic_message(&*payload)
        ))),
    }
}

#[allow(dead_code)]
async fn run_async<T>(f: impl std::future::Future<Output = Result<T, String>>) -> napi::Result<T> {
    use futures::FutureExt as _;
    match std::panic::AssertUnwindSafe(f).catch_unwind().await {
        Ok(result) => result.map_err(napi::Error::from_reason),
        Err(payload) => Err(napi::Error::from_reason(format!(
            "Rust panic: {}",
            panic_message(&*payload)
        ))),
    }
}

/// `analyseContent`.
#[napi(js_name = "analyseContent")]
pub fn analyse_content(html: String, page_url: String, ctx: String) -> napi::Result<String> {
    crate::run(move || {
        let html = crate::js::from_json(&html)?;
        let page_url = crate::js::from_json(&page_url)?;
        let ctx = crate::js::from_json(&ctx)?;
        let out = port::analyse_content(html, page_url, ctx)?;
        crate::js::to_json(&out)
    })
}

/// `analyseContentFromString`.
#[napi(js_name = "analyseContentFromString")]
pub fn analyse_content_from_string(
    html: String,
    page_url: String,
    ctx_json: String,
) -> napi::Result<String> {
    crate::run(move || {
        let html = crate::js::from_json(&html)?;
        let page_url = crate::js::from_json(&page_url)?;
        let ctx_json = crate::js::from_json(&ctx_json)?;
        let out = port::analyse_content_from_string(html, page_url, ctx_json)?;
        crate::js::to_json(&out)
    })
}

/// `textSignals`.
#[napi(js_name = "textSignals")]
pub fn text_signals(text: String, arg1: String) -> napi::Result<String> {
    crate::run(move || {
        let text = crate::js::from_json(&text)?;
        let arg1 = crate::js::from_json(&arg1)?;
        let out = port::text_signals(text, arg1)?;
        crate::js::to_json(&out)
    })
}

/// `attachmentSignals`.
#[napi(js_name = "attachmentSignals")]
pub fn attachment_signals(files: String) -> napi::Result<String> {
    crate::run(move || {
        let files = crate::js::from_json(&files)?;
        let out = port::attachment_signals(files)?;
        crate::js::to_json(&out)
    })
}

/// `languageSignals`.
#[napi(js_name = "languageSignals")]
pub fn language_signals(text: String) -> napi::Result<String> {
    crate::run(move || {
        let text = crate::js::from_json(&text)?;
        let out = port::language_signals(text)?;
        crate::js::to_json(&out)
    })
}

/// `sortSignals`.
#[napi(js_name = "sortSignals")]
pub fn sort_signals(signals: String) -> napi::Result<String> {
    crate::run(move || {
        let signals = crate::js::from_json(&signals)?;
        let out = port::sort_signals(signals)?;
        crate::js::to_json(&out)
    })
}

/// `summarise`.
#[napi(js_name = "summarise")]
pub fn summarise(verdict: String, signals: String, stages: String) -> napi::Result<String> {
    crate::run(move || {
        let verdict = crate::js::from_json(&verdict)?;
        let signals = crate::js::from_json(&signals)?;
        let stages = crate::js::from_json(&stages)?;
        let out = port::summarise(verdict, signals, stages)?;
        crate::js::to_json(&out)
    })
}

/// `analyzeUrl`.
#[napi(js_name = "analyzeUrl")]
pub async fn analyze_url(input: String, arg1: String) -> napi::Result<String> {
    crate::run_async(async move {
        let input = crate::js::from_json(&input)?;
        let arg1 = crate::js::from_json(&arg1)?;
        let out = port::analyze_url(input, arg1).await?;
        crate::js::to_json(&out)
    })
    .await
}

/// `analyzeMessage`.
#[napi(js_name = "analyzeMessage")]
pub async fn analyze_message(arg0: String) -> napi::Result<String> {
    crate::run_async(async move {
        let mut arg0 = crate::js::from_json(&arg0)?;
        let (ret, error): (serde_json::Value, Option<String>) = match port::analyze_message(&mut arg0).await {
            Ok(out) => (serde_json::to_value(&out).map_err(|e| e.to_string())?, None),
            Err(e) => (crate::js::undefined(), Some(e)),
        };
        let mut after = serde_json::Map::new();
        after.insert("0".to_string(), match &arg0 { Some(v) => serde_json::to_value(v).map_err(|e| e.to_string())?, None => crate::js::undefined() });
        crate::js::to_json(&serde_json::json!({ "ret": ret, "after": after, "error": error, "stdout": String::new() }))
    })
    .await
}

/// `extractUrls`.
#[napi(js_name = "extractUrls")]
pub fn extract_urls(text: String) -> napi::Result<String> {
    crate::run(move || {
        let text = crate::js::from_json(&text)?;
        let out = port::extract_urls(text)?;
        crate::js::to_json(&out)
    })
}

/// `extractAnchors`.
#[napi(js_name = "extractAnchors")]
pub fn extract_anchors(html: String) -> napi::Result<String> {
    crate::run(move || {
        let html = crate::js::from_json(&html)?;
        let out = port::extract_anchors(html)?;
        crate::js::to_json(&out)
    })
}

/// `scoreSignals`.
#[napi(js_name = "scoreSignals")]
pub fn score_signals(signals: String) -> napi::Result<String> {
    crate::run(move || {
        let signals = crate::js::from_json(&signals)?;
        let out = port::score_signals(signals)?;
        crate::js::to_json(&out)
    })
}

/// `verdictFor`.
#[napi(js_name = "verdictFor")]
pub fn verdict_for(risk: String) -> napi::Result<String> {
    crate::run(move || {
        let risk = crate::js::from_json(&risk)?;
        let out = port::verdict_for(risk)?;
        crate::js::to_json(&out)
    })
}

/// `analyseLexical`.
#[napi(js_name = "analyseLexical")]
pub fn analyse_lexical(url: String) -> napi::Result<String> {
    crate::run(move || {
        let url = crate::js::from_json(&url)?;
        let out = port::analyse_lexical(url)?;
        crate::js::to_json(&out)
    })
}

/// `normaliseUrl`.
#[napi(js_name = "normaliseUrl")]
pub fn normalise_url(input: String) -> napi::Result<String> {
    crate::run(move || {
        let input = crate::js::from_json(&input)?;
        let out = port::normalise_url(input)?;
        crate::js::to_json(&out)
    })
}

/// `shannonEntropy`.
#[napi(js_name = "shannonEntropy")]
pub fn shannon_entropy(str: String) -> napi::Result<String> {
    crate::run(move || {
        let str = crate::js::from_json(&str)?;
        let out = port::shannon_entropy(str)?;
        crate::js::to_json(&out)
    })
}

/// `lexicalFromString`.
#[napi(js_name = "lexicalFromString")]
pub fn lexical_from_string(url_string: String) -> napi::Result<String> {
    crate::run(move || {
        let url_string = crate::js::from_json(&url_string)?;
        let out = port::lexical_from_string(url_string)?;
        crate::js::to_json(&out)
    })
}

/// `isPrivateIp`.
#[napi(js_name = "isPrivateIp")]
pub fn is_private_ip(ip: String) -> napi::Result<String> {
    crate::run(move || {
        let ip = crate::js::from_json(&ip)?;
        let out = port::is_private_ip(ip)?;
        crate::js::to_json(&out)
    })
}

/// `resolvePublic`.
#[napi(js_name = "resolvePublic")]
pub async fn resolve_public(hostname: String) -> napi::Result<String> {
    crate::run_async(async move {
        let hostname = crate::js::from_json(&hostname)?;
        let out = port::resolve_public(hostname).await?;
        crate::js::to_json(&out)
    })
    .await
}

/// `pinnedLookup`.
#[napi(js_name = "pinnedLookup")]
pub fn pinned_lookup(address: String, family: String) -> napi::Result<String> {
    crate::run(move || {
        let address = crate::js::from_json(&address)?;
        let family = crate::js::from_json(&family)?;
        let out = port::pinned_lookup(address, family)?;
        crate::js::to_json(&out)
    })
}

/// `probeDns`.
#[napi(js_name = "probeDns")]
pub async fn probe_dns(host: String, registrable: String) -> napi::Result<String> {
    crate::run_async(async move {
        let host = crate::js::from_json(&host)?;
        let registrable = crate::js::from_json(&registrable)?;
        let out = port::probe_dns(host, registrable).await?;
        crate::js::to_json(&out)
    })
    .await
}

/// `probeTls`.
#[napi(js_name = "probeTls")]
pub async fn probe_tls(host: String, port: Option<f64>) -> napi::Result<String> {
    crate::run_async(async move {
        let host = crate::js::from_json(&host)?;
        let out = port::probe_tls(host, port).await?;
        crate::js::to_json(&out)
    })
    .await
}

/// `probeHttp`.
#[napi(js_name = "probeHttp")]
pub async fn probe_http(start_url: String) -> napi::Result<String> {
    crate::run_async(async move {
        let start_url = crate::js::from_json(&start_url)?;
        let out = port::probe_http(start_url).await?;
        crate::js::to_json(&out)
    })
    .await
}

/// `withTimeout`.
#[napi(js_name = "withTimeout")]
pub fn with_timeout(promise: String, ms: String, label: String) -> napi::Result<String> {
    crate::run(move || {
        let promise = crate::js::from_json(&promise)?;
        let ms = crate::js::from_json(&ms)?;
        let label = crate::js::from_json(&label)?;
        let out = port::with_timeout(promise, ms, label)?;
        crate::js::to_json(&out)
    })
}

/// `decodeBody`.
#[napi(js_name = "decodeBody")]
pub fn decode_body(buf: String, encoding: String) -> napi::Result<String> {
    crate::run(move || {
        let buf = crate::js::from_json(&buf)?;
        let encoding = crate::js::from_json(&encoding)?;
        let out = port::decode_body(buf, encoding)?;
        crate::js::to_json(&out)
    })
}

/// `assertWebPort`.
#[napi(js_name = "assertWebPort")]
pub fn assert_web_port(url: String) -> napi::Result<String> {
    crate::run(move || {
        let url = crate::js::from_json(&url)?;
        let out = port::assert_web_port(url)?;
        crate::js::to_json(&out)
    })
}

/// `lookupRdap`.
#[napi(js_name = "lookupRdap")]
pub async fn lookup_rdap(domain: String) -> napi::Result<String> {
    crate::run_async(async move {
        let domain = crate::js::from_json(&domain)?;
        let out = port::lookup_rdap(domain).await?;
        crate::js::to_json(&out)
    })
    .await
}

/// `analyseRdap`.
#[napi(js_name = "analyseRdap")]
pub fn analyse_rdap(rdap: String, domain: String) -> napi::Result<String> {
    crate::run(move || {
        let rdap = crate::js::from_json(&rdap)?;
        let domain = crate::js::from_json(&domain)?;
        let out = port::analyse_rdap(rdap, domain)?;
        crate::js::to_json(&out)
    })
}

/// `signOf`.
#[napi(js_name = "signOf")]
pub fn sign_of(id: String) -> napi::Result<String> {
    crate::run(move || {
        let id = crate::js::from_json(&id)?;
        let out = port::sign_of(id)?;
        crate::js::to_json(&out)
    })
}

/// `describe`.
#[napi(js_name = "describe")]
pub fn describe(report: String, d: String) -> napi::Result<String> {
    crate::run(move || {
        let report = crate::js::from_json(&report)?;
        let d = crate::js::from_json(&d)?;
        let out = port::describe(report, d)?;
        crate::js::to_json(&out)
    })
}

/// `snippet`.
#[napi(js_name = "snippet")]
pub fn snippet(report: String, d: String) -> napi::Result<String> {
    crate::run(move || {
        let report = crate::js::from_json(&report)?;
        let d = crate::js::from_json(&d)?;
        let out = port::snippet(report, d)?;
        crate::js::to_json(&out)
    })
}

/// `labelOf`.
#[napi(js_name = "labelOf")]
pub fn label_of(category: String, scam_type: String) -> napi::Result<String> {
    crate::run(move || {
        let category = crate::js::from_json(&category)?;
        let scam_type = crate::js::from_json(&scam_type)?;
        let out = port::label_of(category, scam_type)?;
        crate::js::to_json(&out)
    })
}

/// `classify`.
#[napi(js_name = "classify")]
pub fn classify(text: String, arg1: String) -> napi::Result<String> {
    crate::run(move || {
        let arg1 = crate::js::from_json(&arg1)?;
        let out = port::classify(text, arg1)?;
        crate::js::to_json(&out)
    })
}

/// `readSender`.
#[napi(js_name = "readSender")]
pub fn read_sender(sender: String) -> napi::Result<String> {
    crate::run(move || {
        let sender = crate::js::from_json(&sender)?;
        let out = port::read_sender(sender)?;
        crate::js::to_json(&out)
    })
}

/// `scamById`.
#[napi(js_name = "scamById")]
pub fn scam_by_id(id: String) -> napi::Result<String> {
    crate::run(move || {
        let id = crate::js::from_json(&id)?;
        let out = port::scam_by_id(id)?;
        crate::js::to_json(&out)
    })
}

/// `withoutAdvice`.
#[napi(js_name = "withoutAdvice")]
pub fn without_advice(text: String) -> napi::Result<String> {
    crate::run(move || {
        let text = crate::js::from_json(&text)?;
        let out = port::without_advice(text)?;
        crate::js::to_json(&out)
    })
}

/// `normalise`.
#[napi(js_name = "normalise")]
pub fn normalise(text: String) -> napi::Result<String> {
    crate::run(move || {
        let text = crate::js::from_json(&text)?;
        let out = port::normalise(text)?;
        crate::js::to_json(&out)
    })
}

/// `isShared`.
#[napi(js_name = "isShared")]
pub fn is_shared(host: String) -> napi::Result<String> {
    crate::run(move || {
        let host = crate::js::from_json(&host)?;
        let out = port::is_shared(host)?;
        crate::js::to_json(&out)
    })
}

/// `isOfficial`.
#[napi(js_name = "isOfficial")]
pub fn is_official(host: String) -> napi::Result<String> {
    crate::run(move || {
        let host = crate::js::from_json(&host)?;
        let out = port::is_official(host)?;
        crate::js::to_json(&out)
    })
}

// ---- the binary wire ------------------------------------------------------------------------

type WireBuffers = (
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint32Array,
);

thread_local! {
    static WIRE: std::cell::RefCell<Option<WireBuffers>> = const { std::cell::RefCell::new(None) };
    static PENDING: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
    static SCRATCH: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// Registers the argument, result and argument-length buffers `index.cjs` uses.
#[napi(js_name = "rustAnythingWireInit")]
pub fn rust_anything_wire_init(
    input: napi::bindgen_prelude::Uint8Array,
    output: napi::bindgen_prelude::Uint8Array,
    mut len: napi::bindgen_prelude::Uint32Array,
) {
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        if let Some((_, _, old)) = w.as_mut() {
            // SAFETY: the call is synchronous; JS does not touch `wLen` until it returns.
            let old = unsafe { old.as_mut() };
            if let Some(owner) = old.get_mut(1) {
                *owner = 0;
            }
        }
        // SAFETY: the call is synchronous; JS does not touch `wLen` until it returns.
        if let Some(owner) = unsafe { len.as_mut() }.get_mut(1) {
            *owner = 1;
        }
        *w = Some((input, output, len));
    });
}

/// Copies a result that did not fit into the (now larger) result buffer.
#[napi(js_name = "rustAnythingWireFlush")]
pub fn rust_anything_wire_flush() -> f64 {
    let bytes = PENDING.with(|p| std::mem::take(&mut *p.borrow_mut()));
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        let Some((_, output, _)) = w.as_mut() else {
            return -1.0;
        };
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = bytes.len().min(out.len());
        out[..n].copy_from_slice(&bytes[..n]);
        n as f64
    })
}

/// Reads the argument bytes (`wLen[0]` of them), runs `f`, and writes its result; a negative
/// return is the size of a result that did not fit, kept for `rustAnythingWireFlush`.
fn wire_io(
    f: impl FnOnce(&mut wire::Reader, &mut wire::Writer) -> Result<(), String>,
) -> napi::Result<f64> {
    WIRE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let Some((input, output, len)) = guard.as_mut() else {
            return Err(napi::Error::from_reason(
                "rust-anything: the wire buffers are not registered",
            ));
        };
        let len = (len.first().copied().unwrap_or(0) as usize).min(input.len());
        let mut w = wire::Writer(SCRATCH.with(|s| std::mem::take(&mut *s.borrow_mut())));
        w.0.clear();
        let result = run(|| f(&mut wire::Reader::new(&input[..len]), &mut w));
        let keep = |w: wire::Writer| SCRATCH.with(|s| *s.borrow_mut() = w.0);
        match result {
            // A result of another shape than the TS type: JS runs the call through JSON.
            Err(e) if e.reason.starts_with(wire::MISMATCH) => {
                keep(w);
                return Ok(f64::NAN);
            }
            Err(e) => {
                keep(w);
                let mut m = wire::Writer::default();
                m.string16(&e.reason);
                // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
                let out = unsafe { output.as_mut() };
                if m.0.len() > out.len() {
                    return Err(e);
                }
                out[..m.0.len()].copy_from_slice(&m.0);
                return Ok(f64::INFINITY);
            }
            Ok(()) => {}
        }
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = w.0.len();
        if n > out.len() {
            PENDING.with(|p| *p.borrow_mut() = w.0);
            return Ok(-(n as f64));
        }
        out[..n].copy_from_slice(&w.0);
        keep(w);
        Ok(n as f64)
    })
}

static S_ANALYSE_CONTENT_0: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_CONTENT_1: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_CONTENT_OUT: wire::Schema = wire::Schema::Dyn;

/// `analyseContent` over the binary wire.
#[napi(js_name = "analyseContentWire")]
pub fn analyse_content_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let html: serde_json::Value = wire::read_value(r, &S_ANALYSE_CONTENT_0)?;
        let page_url: serde_json::Value = wire::read_value(r, &S_ANALYSE_CONTENT_1)?;
        let ctx: Option<serde_json::Value> = wire::read_dyn_opt(r)?;
        let out = &port::analyse_content(html, page_url, ctx)?;
        wire::write_value(w, out, &S_ANALYSE_CONTENT_OUT)?;
        Ok(())
    })
}

static S_ANALYSE_CONTENT_FROM_STRING_0: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_CONTENT_FROM_STRING_1: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_CONTENT_FROM_STRING_2: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_CONTENT_FROM_STRING_OUT: wire::Schema = wire::Schema::Dyn;

/// `analyseContentFromString` over the binary wire.
#[napi(js_name = "analyseContentFromStringWire")]
pub fn analyse_content_from_string_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let html: serde_json::Value = wire::read_value(r, &S_ANALYSE_CONTENT_FROM_STRING_0)?;
        let page_url: serde_json::Value = wire::read_value(r, &S_ANALYSE_CONTENT_FROM_STRING_1)?;
        let ctx_json: serde_json::Value = wire::read_value(r, &S_ANALYSE_CONTENT_FROM_STRING_2)?;
        let out = &port::analyse_content_from_string(html, page_url, ctx_json)?;
        wire::write_value(w, out, &S_ANALYSE_CONTENT_FROM_STRING_OUT)?;
        Ok(())
    })
}

static S_TEXT_SIGNALS_0: wire::Schema = wire::Schema::Dyn;
static S_TEXT_SIGNALS_OUT: wire::Schema = wire::Schema::Dyn;

/// `textSignals` over the binary wire.
#[napi(js_name = "textSignalsWire")]
pub fn text_signals_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let text: serde_json::Value = wire::read_value(r, &S_TEXT_SIGNALS_0)?;
        let arg1: Option<serde_json::Value> = wire::read_dyn_opt(r)?;
        let out = &port::text_signals(text, arg1)?;
        wire::write_value(w, out, &S_TEXT_SIGNALS_OUT)?;
        Ok(())
    })
}

static S_ATTACHMENT_SIGNALS_OUT: wire::Schema = wire::Schema::Dyn;

/// `attachmentSignals` over the binary wire.
#[napi(js_name = "attachmentSignalsWire")]
pub fn attachment_signals_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let files: Option<serde_json::Value> = wire::read_dyn_opt(r)?;
        let out = &port::attachment_signals(files)?;
        wire::write_value(w, out, &S_ATTACHMENT_SIGNALS_OUT)?;
        Ok(())
    })
}

static S_LANGUAGE_SIGNALS_0: wire::Schema = wire::Schema::Dyn;
static S_LANGUAGE_SIGNALS_OUT: wire::Schema = wire::Schema::Dyn;

/// `languageSignals` over the binary wire.
#[napi(js_name = "languageSignalsWire")]
pub fn language_signals_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let text: serde_json::Value = wire::read_value(r, &S_LANGUAGE_SIGNALS_0)?;
        let out = &port::language_signals(text)?;
        wire::write_value(w, out, &S_LANGUAGE_SIGNALS_OUT)?;
        Ok(())
    })
}

static S_SORT_SIGNALS_0: wire::Schema = wire::Schema::Dyn;
static S_SORT_SIGNALS_OUT: wire::Schema = wire::Schema::Dyn;

/// `sortSignals` over the binary wire.
#[napi(js_name = "sortSignalsWire")]
pub fn sort_signals_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let signals: serde_json::Value = wire::read_value(r, &S_SORT_SIGNALS_0)?;
        let out = &port::sort_signals(signals)?;
        wire::write_value(w, out, &S_SORT_SIGNALS_OUT)?;
        Ok(())
    })
}

static S_SUMMARISE_0: wire::Schema = wire::Schema::Dyn;
static S_SUMMARISE_1: wire::Schema = wire::Schema::Dyn;
static S_SUMMARISE_OUT: wire::Schema = wire::Schema::Dyn;

/// `summarise` over the binary wire.
#[napi(js_name = "summariseWire")]
pub fn summarise_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let verdict: serde_json::Value = wire::read_value(r, &S_SUMMARISE_0)?;
        let signals: serde_json::Value = wire::read_value(r, &S_SUMMARISE_1)?;
        let stages: Option<serde_json::Value> = wire::read_dyn_opt(r)?;
        let out = &port::summarise(verdict, signals, stages)?;
        wire::write_value(w, out, &S_SUMMARISE_OUT)?;
        Ok(())
    })
}

static S_EXTRACT_URLS_0: wire::Schema = wire::Schema::Dyn;
static S_EXTRACT_URLS_OUT: wire::Schema = wire::Schema::Dyn;

/// `extractUrls` over the binary wire.
#[napi(js_name = "extractUrlsWire")]
pub fn extract_urls_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let text: serde_json::Value = wire::read_value(r, &S_EXTRACT_URLS_0)?;
        let out = &port::extract_urls(text)?;
        wire::write_value(w, out, &S_EXTRACT_URLS_OUT)?;
        Ok(())
    })
}

static S_EXTRACT_ANCHORS_0: wire::Schema = wire::Schema::Dyn;
static S_EXTRACT_ANCHORS_OUT: wire::Schema = wire::Schema::Dyn;

/// `extractAnchors` over the binary wire.
#[napi(js_name = "extractAnchorsWire")]
pub fn extract_anchors_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let html: serde_json::Value = wire::read_value(r, &S_EXTRACT_ANCHORS_0)?;
        let out = &port::extract_anchors(html)?;
        wire::write_value(w, out, &S_EXTRACT_ANCHORS_OUT)?;
        Ok(())
    })
}

static S_SCORE_SIGNALS_0: wire::Schema = wire::Schema::Dyn;
static S_SCORE_SIGNALS_OUT: wire::Schema = wire::Schema::Dyn;

/// `scoreSignals` over the binary wire.
#[napi(js_name = "scoreSignalsWire")]
pub fn score_signals_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let signals: serde_json::Value = wire::read_value(r, &S_SCORE_SIGNALS_0)?;
        let out = &port::score_signals(signals)?;
        wire::write_value(w, out, &S_SCORE_SIGNALS_OUT)?;
        Ok(())
    })
}

static S_VERDICT_FOR_0: wire::Schema = wire::Schema::Dyn;
static S_VERDICT_FOR_OUT: wire::Schema = wire::Schema::Dyn;

/// `verdictFor` over the binary wire.
#[napi(js_name = "verdictForWire")]
pub fn verdict_for_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let risk: serde_json::Value = wire::read_value(r, &S_VERDICT_FOR_0)?;
        let out = &port::verdict_for(risk)?;
        wire::write_value(w, out, &S_VERDICT_FOR_OUT)?;
        Ok(())
    })
}

static S_ANALYSE_LEXICAL_0: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_LEXICAL_OUT: wire::Schema = wire::Schema::Dyn;

/// `analyseLexical` over the binary wire.
#[napi(js_name = "analyseLexicalWire")]
pub fn analyse_lexical_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let url: serde_json::Value = wire::read_value(r, &S_ANALYSE_LEXICAL_0)?;
        let out = &port::analyse_lexical(url)?;
        wire::write_value(w, out, &S_ANALYSE_LEXICAL_OUT)?;
        Ok(())
    })
}

static S_NORMALISE_URL_0: wire::Schema = wire::Schema::Dyn;
static S_NORMALISE_URL_OUT: wire::Schema = wire::Schema::Dyn;

/// `normaliseUrl` over the binary wire.
#[napi(js_name = "normaliseUrlWire")]
pub fn normalise_url_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let input: serde_json::Value = wire::read_value(r, &S_NORMALISE_URL_0)?;
        let out = &port::normalise_url(input)?;
        wire::write_value(w, out, &S_NORMALISE_URL_OUT)?;
        Ok(())
    })
}

static S_SHANNON_ENTROPY_0: wire::Schema = wire::Schema::Dyn;
static S_SHANNON_ENTROPY_OUT: wire::Schema = wire::Schema::Dyn;

/// `shannonEntropy` over the binary wire.
#[napi(js_name = "shannonEntropyWire")]
pub fn shannon_entropy_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let str: serde_json::Value = wire::read_value(r, &S_SHANNON_ENTROPY_0)?;
        let out = &port::shannon_entropy(str)?;
        wire::write_value(w, out, &S_SHANNON_ENTROPY_OUT)?;
        Ok(())
    })
}

static S_LEXICAL_FROM_STRING_0: wire::Schema = wire::Schema::Dyn;
static S_LEXICAL_FROM_STRING_OUT: wire::Schema = wire::Schema::Dyn;

/// `lexicalFromString` over the binary wire.
#[napi(js_name = "lexicalFromStringWire")]
pub fn lexical_from_string_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let url_string: serde_json::Value = wire::read_value(r, &S_LEXICAL_FROM_STRING_0)?;
        let out = &port::lexical_from_string(url_string)?;
        wire::write_value(w, out, &S_LEXICAL_FROM_STRING_OUT)?;
        Ok(())
    })
}

static S_IS_PRIVATE_IP_0: wire::Schema = wire::Schema::Dyn;
static S_IS_PRIVATE_IP_OUT: wire::Schema = wire::Schema::Dyn;

/// `isPrivateIp` over the binary wire.
#[napi(js_name = "isPrivateIpWire")]
pub fn is_private_ip_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let ip: serde_json::Value = wire::read_value(r, &S_IS_PRIVATE_IP_0)?;
        let out = &port::is_private_ip(ip)?;
        wire::write_value(w, out, &S_IS_PRIVATE_IP_OUT)?;
        Ok(())
    })
}

static S_PINNED_LOOKUP_0: wire::Schema = wire::Schema::Dyn;
static S_PINNED_LOOKUP_1: wire::Schema = wire::Schema::Dyn;
static S_PINNED_LOOKUP_OUT: wire::Schema = wire::Schema::Dyn;

/// `pinnedLookup` over the binary wire.
#[napi(js_name = "pinnedLookupWire")]
pub fn pinned_lookup_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let address: serde_json::Value = wire::read_value(r, &S_PINNED_LOOKUP_0)?;
        let family: serde_json::Value = wire::read_value(r, &S_PINNED_LOOKUP_1)?;
        let out = &port::pinned_lookup(address, family)?;
        wire::write_value(w, out, &S_PINNED_LOOKUP_OUT)?;
        Ok(())
    })
}

static S_WITH_TIMEOUT_0: wire::Schema = wire::Schema::Dyn;
static S_WITH_TIMEOUT_1: wire::Schema = wire::Schema::Dyn;
static S_WITH_TIMEOUT_2: wire::Schema = wire::Schema::Dyn;
static S_WITH_TIMEOUT_OUT: wire::Schema = wire::Schema::Dyn;

/// `withTimeout` over the binary wire.
#[napi(js_name = "withTimeoutWire")]
pub fn with_timeout_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let promise: serde_json::Value = wire::read_value(r, &S_WITH_TIMEOUT_0)?;
        let ms: serde_json::Value = wire::read_value(r, &S_WITH_TIMEOUT_1)?;
        let label: serde_json::Value = wire::read_value(r, &S_WITH_TIMEOUT_2)?;
        let out = &port::with_timeout(promise, ms, label)?;
        wire::write_value(w, out, &S_WITH_TIMEOUT_OUT)?;
        Ok(())
    })
}

static S_DECODE_BODY_0: wire::Schema = wire::Schema::Dyn;
static S_DECODE_BODY_1: wire::Schema = wire::Schema::Dyn;
static S_DECODE_BODY_OUT: wire::Schema = wire::Schema::Dyn;

/// `decodeBody` over the binary wire.
#[napi(js_name = "decodeBodyWire")]
pub fn decode_body_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let buf: serde_json::Value = wire::read_value(r, &S_DECODE_BODY_0)?;
        let encoding: serde_json::Value = wire::read_value(r, &S_DECODE_BODY_1)?;
        let out = &port::decode_body(buf, encoding)?;
        wire::write_value(w, out, &S_DECODE_BODY_OUT)?;
        Ok(())
    })
}

static S_ASSERT_WEB_PORT_0: wire::Schema = wire::Schema::Dyn;
static S_ASSERT_WEB_PORT_OUT: wire::Schema = wire::Schema::Dyn;

/// `assertWebPort` over the binary wire.
#[napi(js_name = "assertWebPortWire")]
pub fn assert_web_port_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let url: serde_json::Value = wire::read_value(r, &S_ASSERT_WEB_PORT_0)?;
        let out = &port::assert_web_port(url)?;
        wire::write_value(w, out, &S_ASSERT_WEB_PORT_OUT)?;
        Ok(())
    })
}

static S_ANALYSE_RDAP_0: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_RDAP_1: wire::Schema = wire::Schema::Dyn;
static S_ANALYSE_RDAP_OUT: wire::Schema = wire::Schema::Dyn;

/// `analyseRdap` over the binary wire.
#[napi(js_name = "analyseRdapWire")]
pub fn analyse_rdap_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let rdap: serde_json::Value = wire::read_value(r, &S_ANALYSE_RDAP_0)?;
        let domain: serde_json::Value = wire::read_value(r, &S_ANALYSE_RDAP_1)?;
        let out = &port::analyse_rdap(rdap, domain)?;
        wire::write_value(w, out, &S_ANALYSE_RDAP_OUT)?;
        Ok(())
    })
}

static S_SIGN_OF_0: wire::Schema = wire::Schema::Dyn;
static S_SIGN_OF_OUT: wire::Schema = wire::Schema::Dyn;

/// `signOf` over the binary wire.
#[napi(js_name = "signOfWire")]
pub fn sign_of_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let id: serde_json::Value = wire::read_value(r, &S_SIGN_OF_0)?;
        let out = &port::sign_of(id)?;
        wire::write_value(w, out, &S_SIGN_OF_OUT)?;
        Ok(())
    })
}

static S_DESCRIBE_0: wire::Schema = wire::Schema::Dyn;
static S_DESCRIBE_OUT: wire::Schema = wire::Schema::Dyn;

/// `describe` over the binary wire.
#[napi(js_name = "describeWire")]
pub fn describe_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let report: serde_json::Value = wire::read_value(r, &S_DESCRIBE_0)?;
        let d: Option<serde_json::Value> = wire::read_dyn_opt(r)?;
        let out = &port::describe(report, d)?;
        wire::write_value(w, out, &S_DESCRIBE_OUT)?;
        Ok(())
    })
}

static S_SNIPPET_0: wire::Schema = wire::Schema::Dyn;
static S_SNIPPET_OUT: wire::Schema = wire::Schema::Dyn;

/// `snippet` over the binary wire.
#[napi(js_name = "snippetWire")]
pub fn snippet_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let report: serde_json::Value = wire::read_value(r, &S_SNIPPET_0)?;
        let d: Option<serde_json::Value> = wire::read_dyn_opt(r)?;
        let out = &port::snippet(report, d)?;
        wire::write_value(w, out, &S_SNIPPET_OUT)?;
        Ok(())
    })
}

static S_LABEL_OF_0: wire::Schema = wire::Schema::Dyn;
static S_LABEL_OF_1: wire::Schema = wire::Schema::Dyn;
static S_LABEL_OF_OUT: wire::Schema = wire::Schema::Dyn;

/// `labelOf` over the binary wire.
#[napi(js_name = "labelOfWire")]
pub fn label_of_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let category: serde_json::Value = wire::read_value(r, &S_LABEL_OF_0)?;
        let scam_type: serde_json::Value = wire::read_value(r, &S_LABEL_OF_1)?;
        let out = &port::label_of(category, scam_type)?;
        wire::write_value(w, out, &S_LABEL_OF_OUT)?;
        Ok(())
    })
}

static S_CLASSIFY_OUT: wire::Schema = wire::Schema::Dyn;

/// `classify` over the binary wire.
#[napi(js_name = "classifyWire")]
pub fn classify_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let text: String = r.string16()?;
        let arg1: Option<serde_json::Value> = wire::read_dyn_opt(r)?;
        let out = &port::classify(text, arg1)?;
        wire::write_value(w, out, &S_CLASSIFY_OUT)?;
        Ok(())
    })
}

static S_READ_SENDER_0: wire::Schema = wire::Schema::Dyn;
static S_READ_SENDER_OUT: wire::Schema = wire::Schema::Dyn;

/// `readSender` over the binary wire.
#[napi(js_name = "readSenderWire")]
pub fn read_sender_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let sender: serde_json::Value = wire::read_value(r, &S_READ_SENDER_0)?;
        let out = &port::read_sender(sender)?;
        wire::write_value(w, out, &S_READ_SENDER_OUT)?;
        Ok(())
    })
}

static S_SCAM_BY_ID_0: wire::Schema = wire::Schema::Dyn;
static S_SCAM_BY_ID_OUT: wire::Schema = wire::Schema::Dyn;

/// `scamById` over the binary wire.
#[napi(js_name = "scamByIdWire")]
pub fn scam_by_id_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let id: serde_json::Value = wire::read_value(r, &S_SCAM_BY_ID_0)?;
        let out = &port::scam_by_id(id)?;
        wire::write_value(w, out, &S_SCAM_BY_ID_OUT)?;
        Ok(())
    })
}

static S_WITHOUT_ADVICE_0: wire::Schema = wire::Schema::Dyn;
static S_WITHOUT_ADVICE_OUT: wire::Schema = wire::Schema::Dyn;

/// `withoutAdvice` over the binary wire.
#[napi(js_name = "withoutAdviceWire")]
pub fn without_advice_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let text: serde_json::Value = wire::read_value(r, &S_WITHOUT_ADVICE_0)?;
        let out = &port::without_advice(text)?;
        wire::write_value(w, out, &S_WITHOUT_ADVICE_OUT)?;
        Ok(())
    })
}

static S_NORMALISE_0: wire::Schema = wire::Schema::Dyn;
static S_NORMALISE_OUT: wire::Schema = wire::Schema::Dyn;

/// `normalise` over the binary wire.
#[napi(js_name = "normaliseWire")]
pub fn normalise_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let text: serde_json::Value = wire::read_value(r, &S_NORMALISE_0)?;
        let out = &port::normalise(text)?;
        wire::write_value(w, out, &S_NORMALISE_OUT)?;
        Ok(())
    })
}

static S_IS_SHARED_0: wire::Schema = wire::Schema::Dyn;
static S_IS_SHARED_OUT: wire::Schema = wire::Schema::Dyn;

/// `isShared` over the binary wire.
#[napi(js_name = "isSharedWire")]
pub fn is_shared_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let host: serde_json::Value = wire::read_value(r, &S_IS_SHARED_0)?;
        let out = &port::is_shared(host)?;
        wire::write_value(w, out, &S_IS_SHARED_OUT)?;
        Ok(())
    })
}

static S_IS_OFFICIAL_0: wire::Schema = wire::Schema::Dyn;
static S_IS_OFFICIAL_OUT: wire::Schema = wire::Schema::Dyn;

/// `isOfficial` over the binary wire.
#[napi(js_name = "isOfficialWire")]
pub fn is_official_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let host: serde_json::Value = wire::read_value(r, &S_IS_OFFICIAL_0)?;
        let out = &port::is_official(host)?;
        wire::write_value(w, out, &S_IS_OFFICIAL_OUT)?;
        Ok(())
    })
}
