// sw.js — FraudShield service worker.
// Handles:
//   • PWA share_target POST — stores shared content in IndexedDB, opens analyzer.
//   • Basic offline shell: serves /offline.html when the network is unavailable.
// Never logs or persists share payloads beyond the in-memory handoff to analyzer.html.

const CACHE_VERSION = 'fs-v2';
const SHELL = ['/offline.html', '/favicon.svg?v=2'];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE_VERSION).then(c => c.addAll(SHELL)));
    self.skipWaiting();
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

// ---------------------------------------------------------------- Share target
// The manifest sends a POST to /share. The SW intercepts it, stores the payload
// in a small IndexedDB record keyed "pending_share", then redirects to
// /analyzer.html?from=share.  The analyzer page reads and deletes the record.
// Nothing is sent to the server or put in the URL.
const DB_NAME = 'fs-share';
const DB_STORE = 'pending';

function openShareDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function storeShare(data) {
    const db = await openShareDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(data, 'pending');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
    });
}

self.addEventListener('fetch', e => {
    const { request } = e;
    const url = new URL(request.url);

    // Never intercept API calls or cross-origin requests — always go to network.
    if (url.pathname.startsWith('/api/')) return;
    if (url.origin !== self.location.origin) return;

    // Handle share_target POST.
    if (request.method === 'POST' && url.pathname === '/share') {
        e.respondWith((async () => {
            try {
                const fd = await request.formData();
                const payload = {
                    title: fd.get('title') || '',
                    text: fd.get('text') || '',
                    url: fd.get('url') || '',
                    hasImage: false,
                    ts: Date.now(),
                };
                // Store image as data URL if present (kept only in memory).
                const img = fd.get('image');
                if (img && img.size > 0) {
                    const buf = await img.arrayBuffer();
                    const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
                    payload.imageDataUrl = `data:${img.type};base64,${b64}`;
                    payload.hasImage = true;
                }
                await storeShare(payload);
            } catch { /* fall through to redirect even on error */ }
            return Response.redirect('/analyzer.html?from=share', 303);
        })());
        return;
    }

    // Offline fallback for navigation requests.
    if (request.mode === 'navigate') {
        e.respondWith(
            fetch(request).catch(() => caches.match('/offline.html'))
        );
    }
});
