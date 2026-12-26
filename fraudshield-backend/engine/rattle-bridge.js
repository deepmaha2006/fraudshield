// engine/rattle-bridge.js
// Unified bridge: probe, RDAP, and netguard — served by the Rattle engine.
//
// Canonical source:  fraudshield-backend/rattle/src/{netguard,probe,rdap}.rt
//
// Runtime strategy:
//   ENGINE=rattle  → spawns the compiled Rattle binary (rattle/bin/engine).
//   ENGINE=js      → forces the embedded JS fallback below.
//   default        → tries the binary; falls back to JS silently if not found.
//
// The embedded JS fallback is a 1-to-1 copy of the original netguard / probe / rdap
// logic and is kept here only until the Rattle binary is part of the CI pipeline.

'use strict';

const path  = require('path');
const cp    = require('child_process');

// ─── Rattle subprocess interface ───────────────────────────────────────────────

const RATTLE_BIN = path.join(__dirname, '..', 'rattle', 'bin', 'engine');
let _rattleAvail = null; // null = unknown, true/false after first check

function rattleAvailable() {
    if (_rattleAvail !== null) return _rattleAvail;
    try {
        require('fs').accessSync(RATTLE_BIN, require('fs').constants.X_OK);
        _rattleAvail = true;
    } catch {
        _rattleAvail = false;
    }
    return _rattleAvail;
}

function useRattle() {
    const e = process.env.ENGINE;
    if (e === 'js')     return false;
    if (e === 'rattle') return true;
    return rattleAvailable();
}

const RATTLE_TIMEOUT_MS = 10_000;

function rattleCall(cmd) {
    return new Promise((resolve, reject) => {
        const proc = cp.spawn(RATTLE_BIN, [], { stdio: ['pipe', 'pipe', 'inherit'] });
        let out = '';
        const timer = setTimeout(() => {
            proc.kill();
            reject(new Error('Rattle engine timed out after 10 s'));
        }, RATTLE_TIMEOUT_MS);
        proc.stdout.on('data', d => { out += d; });
        proc.on('error', err => { clearTimeout(timer); reject(err); });
        proc.on('close', code => {
            clearTimeout(timer);
            if (code !== 0) return reject(new Error(`Rattle engine exited ${code}`));
            try {
                const parsed = JSON.parse(out.trim());
                resolve(parsed);
            } catch (e) {
                reject(new Error(`Rattle engine returned invalid JSON: ${e.message}`));
            }
        });
        proc.stdin.write(JSON.stringify(cmd) + '\n');
        proc.stdin.end();
    });
}

// rattleCallWithFallback: use this instead of rattleCall for any future rattle-backed export.
// When ENGINE=rattle but the binary crashes, times out, or returns bad JSON, it logs a
// warning and re-runs the same work via the inline JS implementation.
function rattleCallWithFallback(cmd, jsFallback) { // eslint-disable-line no-unused-vars
    if (!useRattle()) return jsFallback();
    return rattleCall(cmd).catch(err => {
        process.stderr.write(`[FraudShield] Rattle engine failed (${err.message}), falling back to JS\n`);
        _rattleAvail = false; // suppress further attempts this process lifetime
        return jsFallback();
    });
}

// ─── Shared helpers (used by both paths) ──────────────────────────────────────

function withTimeout(promise, ms, label) {
    let t;
    return Promise.race([
        promise,
        new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms); }),
    ]).finally(() => clearTimeout(t));
}

// ─── Netguard (JS fallback) ────────────────────────────────────────────────────

const dns = require('dns');
const net = require('net');
const dnsp = dns.promises;

function ipv4ToInt(ip) {
    return ip.split('.').reduce((acc, oct) => (acc << 8) + Number(oct), 0) >>> 0;
}
const V4_BLOCKS = [
    ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
    ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
    ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
    ['224.0.0.0', 4], ['240.0.0.0', 4],
].map(([base, bits]) => [ipv4ToInt(base), bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0]);

function isPrivateIp(ip) {
    if (net.isIPv4(ip)) {
        const n = ipv4ToInt(ip);
        return V4_BLOCKS.some(([base, mask]) => ((n & mask) >>> 0) === base);
    }
    if (net.isIPv6(ip)) {
        const lower = ip.toLowerCase();
        const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
        if (mapped) return isPrivateIp(mapped[1]);
        return lower === '::' || lower === '::1' ||
            /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) ||
            /^ff/.test(lower) || lower.startsWith('2001:db8') || lower.startsWith('64:ff9b');
    }
    return true;
}

class BlockedAddressError extends Error {
    constructor(host, ip) {
        super(`Refused to connect: ${host} resolves to non-public address ${ip}`);
        this.code = 'EBLOCKED'; this.ip = ip;
    }
}

async function resolvePublic(hostname) {
    if (net.isIP(hostname)) {
        if (isPrivateIp(hostname)) throw new BlockedAddressError(hostname, hostname);
        return [{ address: hostname, family: net.isIPv6(hostname) ? 6 : 4 }];
    }
    const records = await dnsp.lookup(hostname, { all: true, verbatim: true });
    for (const r of records) {
        if (isPrivateIp(r.address)) throw new BlockedAddressError(hostname, r.address);
    }
    return records;
}

function pinnedLookup(address, family) {
    return (_hostname, options, cb) => {
        if (typeof options === 'function') cb = options;
        if (options && options.all) return cb(null, [{ address, family }]);
        cb(null, address, family);
    };
}

// ─── Probe (JS fallback) ───────────────────────────────────────────────────────

const tls   = require('tls');
const http  = require('http');
const https = require('https');
const zlib  = require('zlib');
const { parse: parseDomain } = require('tldts');

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const MAX_BODY    = 1.5 * 1024 * 1024;
const MAX_DECODED = 3   * 1024 * 1024;
const MAX_HOPS    = 8;
const ALLOWED_PORTS = new Set([80, 443, 8000, 8008, 8080, 8443, 8888]);

const settle = p => p.then(v => v, () => null);

// Codes from the system resolver (or Vercel sandbox) that do NOT mean "domain exists but
// is unreachable". Instead they mean the resolver itself is unavailable or busy, so we
// fall back to a direct DNS resolver before deciding whether the domain exists.
// EBUSY  — Vercel: non-existent domain lookup returns EBUSY on the sandbox resolver
// EAI_AGAIN — transient resolver failure (e.g. resolver restarting)
// ESERVFAIL — upstream resolver returned SERVFAIL (not authoritative NXDOMAIN)
// ETIMEOUT is intentionally NOT here: a resolver timeout is not evidence of nxdomain.
const TRANSIENT_DNS_CODES = new Set(['EBUSY', 'EAI_AGAIN', 'ESERVFAIL']);

let workingResolver = null;
async function getResolver() {
    if (workingResolver) return workingResolver;
    for (const servers of [dns.getServers(), ['1.1.1.1', '8.8.8.8']]) {
        const r = new dns.promises.Resolver({ timeout: 2500, tries: 1 });
        try {
            r.setServers(servers);
            await r.resolveNs('iana.org');
            workingResolver = r;
            return r;
        } catch { /* try next */ }
    }
    return null;
}

async function probeDns(host, registrable) {
    let addresses = [];
    let nxdomain  = false;
    try {
        addresses = await dns.promises.lookup(host, { all: true, verbatim: true });
    } catch (e) {
        nxdomain = e.code === 'ENOTFOUND' || e.code === 'ENODATA';
        if (!nxdomain && TRANSIENT_DNS_CODES.has(e.code)) {
            const r = await getResolver();
            if (r) {
                // Only ENOTFOUND/ENODATA from the direct resolver mean nxdomain.
                // ETIMEOUT, ECONNREFUSED, etc. from the resolver are NOT nxdomain.
                try { await r.resolve4(host); } catch (e2) { nxdomain = e2.code === 'ENOTFOUND' || e2.code === 'ENODATA'; }
            }
        }
        if (!nxdomain) throw e;
    }
    const resolver = await getResolver();
    const q = fn => resolver ? settle(fn(resolver)) : Promise.resolve(null);
    const [a, mx, ns, txt, dmarcTxt] = await Promise.all([
        q(r => r.resolve4(host, { ttl: true })),
        q(r => r.resolveMx(registrable)),
        q(r => r.resolveNs(registrable)),
        q(r => r.resolveTxt(registrable)),
        q(r => r.resolveTxt(`_dmarc.${registrable}`)),
    ]);
    const spf   = (txt || []).map(r => r.join('')).find(r => r.toLowerCase().startsWith('v=spf1'))  || null;
    const dmarc = (dmarcTxt || []).map(r => r.join('')).find(r => r.toLowerCase().startsWith('v=dmarc1')) || null;
    const ttlByIp = new Map((a || []).map(r => [r.address, r.ttl]));
    return {
        a: addresses.filter(r => r.family === 4).map(r => ({ address: r.address, ttl: ttlByIp.get(r.address) ?? null })),
        aaaa: addresses.filter(r => r.family === 6).map(r => r.address),
        recordQueries: Boolean(resolver),
        mx: (mx || []).sort((x, y) => x.priority - y.priority).map(r => `${r.priority} ${r.exchange}`),
        ns: ns || [],
        spf, dmarc,
        resolves: addresses.length > 0,
        nxdomain,
    };
}

function assertWebPort(url) {
    const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80);
    if (!ALLOWED_PORTS.has(port)) throw Object.assign(new Error(`Refused to connect to non-web port ${port}`), { code: 'EBLOCKEDPORT' });
    return port;
}

function decodeBody(buf, encoding) {
    const opts = { maxOutputLength: MAX_DECODED, finishFlush: zlib.constants.Z_SYNC_FLUSH };
    try {
        if (encoding === 'gzip')    return zlib.gunzipSync(buf, opts);
        if (encoding === 'deflate') return zlib.inflateSync(buf, opts);
        if (encoding === 'br')      return zlib.brotliDecompressSync(buf, { maxOutputLength: MAX_DECODED, finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH });
    } catch { return Buffer.alloc(0); }
    return buf;
}

async function probeTls(host, port = 443) {
    assertWebPort(new URL(`https://x:${port}`));
    const [target] = await resolvePublic(host);
    // nosemgrep: problem-based-packs.insecure-transport.js-node.bypass-tls-verification.bypass-tls-verification
    // Deliberate: we inspect untrusted-site certificates; no credentials are sent.
    return withTimeout(new Promise((resolve, reject) => {
        const socket = tls.connect({
            host: target.address,
            servername: /^[\d.]+$|:/.test(host) ? undefined : host,
            port,
            rejectUnauthorized: false,
            lookup: pinnedLookup(target.address, target.family),
        }, () => {
            const cert = socket.getPeerCertificate(true);
            const result = {
                authorized: socket.authorized,
                authorizationError: socket.authorizationError ? String(socket.authorizationError) : null,
                protocol: socket.getProtocol(),
                subject: cert.subject || {},
                issuer:  cert.issuer  || {},
                validFrom: cert.valid_from ? new Date(cert.valid_from).toISOString() : null,
                validTo:   cert.valid_to   ? new Date(cert.valid_to).toISOString()   : null,
                sans: (cert.subjectaltname || '').split(',').map(s => s.trim().replace(/^DNS:/, '')).filter(Boolean).slice(0, 25),
                fingerprint256: cert.fingerprint256 || null,
                selfSigned: Boolean(cert.issuerCertificate && cert.issuerCertificate.fingerprint256 === cert.fingerprint256),
            };
            socket.end(); resolve(result);
        });
        socket.on('error', reject);
    }), 7000, 'TLS handshake');
}

async function fetchOnce(url) {
    const [target] = await resolvePublic(url.hostname.replace(/^\[|\]$/g, ''));
    assertWebPort(url);
    const mod     = url.protocol === 'https:' ? https : http;
    const started = Date.now();
    return withTimeout(new Promise((resolve, reject) => {
        // nosemgrep: problem-based-packs.insecure-transport.js-node.bypass-tls-verification.bypass-tls-verification
        const req = mod.request({
            protocol: url.protocol, hostname: url.hostname,
            port: url.port || undefined,
            path: url.pathname + url.search,
            method: 'GET',
            lookup: pinnedLookup(target.address, target.family),
            rejectUnauthorized: false,
            headers: {
                'User-Agent': BROWSER_UA,
                'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
                'Accept-Language': 'en-IN,en;q=0.9',
                'Accept-Encoding': 'gzip, deflate, br',
            },
        }, res => {
            const chunks = []; let size = 0;
            const type = String(res.headers['content-type'] || '');
            const wantBody = res.statusCode < 300 || res.statusCode >= 400;
            res.on('data', c => {
                if (!wantBody) return;
                size += c.length;
                if (size > MAX_BODY) { res.destroy(); return; }
                chunks.push(c);
            });
            const finish = () => {
                const raw = decodeBody(Buffer.concat(chunks), res.headers['content-encoding']);
                resolve({
                    url: url.href, ip: target.address, status: res.statusCode,
                    headers: res.headers, contentType: type,
                    body: /html|text\/plain|xml/i.test(type) ? raw.toString('utf8') : '',
                    bytes: size, truncated: size > MAX_BODY, timeMs: Date.now() - started,
                });
            };
            res.on('end', finish); res.on('close', finish);
        });
        req.on('error', reject); req.end();
    }), 9000, `HTTP request to ${url.host}`);
}

async function probeHttp(startUrl) {
    const chain = [];
    let current = startUrl;
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
        const res = await fetchOnce(current);
        const location = res.headers.location;
        chain.push({
            url: res.url, status: res.status, ip: res.ip, timeMs: res.timeMs,
            server: res.headers.server || null,
            registrableDomain: parseDomain(res.url).domain || current.hostname,
        });
        if (res.status >= 300 && res.status < 400 && location) {
            current = new URL(location, current);
            if (!['http:', 'https:'].includes(current.protocol)) break;
            continue;
        }
        return { chain, final: res };
    }
    return { chain, final: null, tooManyRedirects: true };
}

// ─── RDAP (JS fallback) ────────────────────────────────────────────────────────

const rdapCache = new Map();
const RDAP_TTL  = 60 * 60 * 1000;
const RDAP_HEADERS = { Accept: 'application/rdap+json, application/json', 'User-Agent': 'FraudShield-SOC/2.0 (+rdap lookup)' };

let bootstrap = null;
async function registryFor(domain) {
    if (!bootstrap || Date.now() - bootstrap.at > 24 * RDAP_TTL) {
        const res  = await fetch('https://data.iana.org/rdap/dns.json', { headers: RDAP_HEADERS });
        if (!res.ok) throw new Error(`IANA bootstrap HTTP ${res.status}`);
        const data = await res.json();
        const services = new Map();
        for (const [tlds, urls] of data.services) {
            const base = urls.find(u => u.startsWith('https://')) || urls[0];
            for (const tld of tlds) services.set(tld.toLowerCase(), base.endsWith('/') ? base : base + '/');
        }
        bootstrap = { at: Date.now(), services };
    }
    const labels = domain.toLowerCase().split('.');
    for (let i = 1; i < labels.length; i++) {
        const base = bootstrap.services.get(labels.slice(i).join('.'));
        if (base) return base;
    }
    return null;
}

async function lookupRdap(domain) {
    const hit = rdapCache.get(domain);
    if (hit && Date.now() - hit.at < RDAP_TTL) return hit.value;
    const base = await registryFor(domain);
    if (!base) throw new Error(`No RDAP service published for .${domain.split('.').slice(1).join('.')}`);
    const ctrl  = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
        const res = await fetch(`${base}domain/${encodeURIComponent(domain)}`, { headers: RDAP_HEADERS, redirect: 'follow', signal: ctrl.signal });
        if (res.status === 404) {
            const value = { found: false };
            rdapCache.set(domain, { at: Date.now(), value });
            return value;
        }
        if (!res.ok) throw new Error(`RDAP HTTP ${res.status}`);
        const data = await res.json();
        const event = action => (data.events || []).find(e => e.eventAction === action)?.eventDate || null;
        const registrarEntity = (data.entities || []).find(e => (e.roles || []).includes('registrar'));
        const registrar = registrarEntity?.vcardArray?.[1]?.find(v => v[0] === 'fn')?.[3] || registrarEntity?.handle || null;
        const value = {
            found: true,
            registered:  event('registration'),
            expires:     event('expiration'),
            lastChanged: event('last changed'),
            registrar,
            status:      data.status || [],
            nameservers: (data.nameservers || []).map(n => (n.ldhName || '').toLowerCase()).filter(Boolean),
        };
        rdapCache.set(domain, { at: Date.now(), value });
        return value;
    } finally {
        clearTimeout(timer);
    }
}

function analyseRdap(rdap, domain) {
    const signals = [];
    const add = (id, label, detail, weight, severity) => signals.push({ id, category: 'Domain registration', label, detail, weight, severity });
    if (!rdap) return { ageDays: null, signals };
    if (!rdap.found) {
        add('unregistered', 'Domain is not registered', `The registry has no record of ${domain}; the link cannot belong to a real organisation.`, 0.5, 'high');
        return { ageDays: null, signals };
    }
    let ageDays = null;
    if (rdap.registered) {
        ageDays = Math.floor((Date.now() - new Date(rdap.registered).getTime()) / 86400000);
        if      (ageDays < 7)        add('age-days',       'Domain registered days ago',    `${domain} is ${ageDays} day(s) old.`,                 0.7,   'critical');
        else if (ageDays < 30)       add('age-weeks',      'Newly registered domain',       `${domain} is ${ageDays} days old.`,                  0.5,   'high');
        else if (ageDays < 180)      add('age-months',     'Young domain',                  `${domain} is ${ageDays} days old.`,                  0.2,   'medium');
        else if (ageDays > 5 * 365)  add('age-established','Long-established domain',       `Registered ${Math.floor(ageDays / 365)} years ago.`, -0.45, 'trust');
        else if (ageDays > 2 * 365)  add('age-mature',     'Mature domain',                 `Registered ${Math.floor(ageDays / 365)} years ago.`, -0.3,  'trust');
    }
    if (rdap.registered && rdap.expires) {
        const termDays = (new Date(rdap.expires) - new Date(rdap.registered)) / 86400000;
        if (ageDays !== null && ageDays < 365 && termDays <= 370)
            add('short-term', 'Minimum one-year registration', 'Throwaway domains are rarely registered for longer than the minimum term.', 0.1, 'low');
    }
    const holds = rdap.status.filter(s => /hold|suspend|redemption|pending delete/i.test(s));
    if (holds.length) add('registry-hold', 'Registry has suspended this domain', `Status: ${holds.join(', ')} — registries apply holds after abuse reports.`, 0.55, 'high');
    return { ageDays, signals };
}

// ─── Rattle-aware wrappers ─────────────────────────────────────────────────────

async function rattleProbeDns(host, registrable) {
    if (!useRattle()) return probeDns(host, registrable);
    const r = await rattleCall({ cmd: 'probe', url: `https://${host}`, host, registrable });
    if (!r.ok) throw new Error(r.error);
    return r.result.dns;
}

async function rattleProbeHttp(startUrl) {
    if (!useRattle()) return probeHttp(startUrl);
    const r = await rattleCall({ cmd: 'probe', url: String(startUrl), host: new URL(String(startUrl)).hostname, registrable: '' });
    if (!r.ok) throw new Error(r.error);
    return r.result;
}

async function rattleProbeTls(host, port) {
    if (!useRattle()) return probeTls(host, port);
    // Rattle probe includes TLS; extract from result.
    const r = await rattleCall({ cmd: 'probe', url: `https://${host}`, host, registrable: '' });
    if (!r.ok) throw new Error(r.error);
    return r.result.tls || null;
}

async function rattleLookupRdap(domain) {
    if (!useRattle()) return lookupRdap(domain);
    const r = await rattleCall({ cmd: 'rdap', domain });
    if (!r.ok) throw new Error(r.error);
    return r.result;
}

module.exports = {
    // netguard
    isPrivateIp, resolvePublic, pinnedLookup, BlockedAddressError,
    // probe
    probeDns:  rattleProbeDns,
    probeTls:  rattleProbeTls,
    probeHttp: rattleProbeHttp,
    withTimeout,
    decodeBody,
    assertWebPort,
    MAX_DECODED,
    // rdap
    lookupRdap:  rattleLookupRdap,
    analyseRdap,
};
