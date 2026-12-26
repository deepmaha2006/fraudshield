// reset-password.js — completes a password reset. The token arrives in the URL
// fragment (never sent to the server in the request line or Referer) and is
// removed from the address bar immediately.

(() => {
    const $ = id => document.getElementById(id);
    const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
    history.replaceState(null, '', location.pathname);

    const showError = msg => { $('rp-error').textContent = msg; $('rp-error').hidden = !msg; };

    // Attached before anything can fail: the browser must never submit this form by itself.
    $('reset-form').addEventListener('submit', async e => {
        e.preventDefault();
        showError('');
        if ($('rp-pass').value !== $('rp-pass2').value) return showError('The passwords do not match.');
        $('rp-submit').disabled = true;
        try {
            const res = await fetch('/api/password/reset', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, newPassword: $('rp-pass').value }),
            }).catch(() => { throw new Error('Could not reach the server. Check your connection and try again.'); });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                if (/link/i.test(data.message || '')) $('rp-new').hidden = false;
                throw new Error(data.message || 'Reset failed. Please try again.');
            }
            $('reset-form').reset();
            $('reset-form').hidden = true;
            $('reset-form').style.display = 'none';
            $('rp-message').textContent = data.message;
            $('rp-success').hidden = false;
        } catch (err) {
            showError(err.message);
            $('rp-submit').disabled = false;
        }
    });

    if (!/^[\w-]{20,100}$/.test(token)) {
        showError('This reset link is incomplete or was already opened. Request a new one.');
        $('rp-submit').disabled = true;
        $('rp-new').hidden = false;
    }
})();
