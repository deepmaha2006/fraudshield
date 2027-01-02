// verify-email.js — confirms e-mail ownership. Token arrives in the URL fragment
// (never sent in the request line or Referer) and is removed immediately.

(async () => {
    const $ = id => document.getElementById(id);
    const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
    history.replaceState(null, '', location.pathname);
    const show = (title, msg) => {
        $('verify-title').textContent = title;
        $('verify-message').textContent = msg;
        $('verify-next').hidden = false;
    };

    if (!/^[\w-]{20,100}$/.test(token)) return show('Link not valid', 'This confirmation link is incomplete. Request a new one from your profile page.');
    try {
        const res = await fetch('/api/email/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token }),
        });
        const data = await res.json().catch(() => ({}));
        show(res.ok ? 'E-mail confirmed' : 'Link not valid', data.message || 'Confirmation failed. Try the link again.');
    } catch {
        show('No connection', 'Could not reach the server. Open the link again when you are online.');
    }
})();
