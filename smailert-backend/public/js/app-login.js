// app-login.js: the last step of "Continue with …" in the Android app. This page is open in the phone's browser and hands
// the one-time code to the app. The code is useless without a secret that never left the app.
(() => {
    const $ = id => document.getElementById(id), hash = new URLSearchParams(location.hash.slice(1)), code = hash.get('code');
    history.replaceState(null, '', location.pathname);
    if (!code || !/^v1:[\w+/=:]{20,1900}$/.test(code)) {
        $('al-title').textContent = 'That did not work';
        $('al-text').textContent = hash.get('error') === 'email' ? 'That account has no confirmed e-mail address. Go back to the Smailert app and sign in another way.' : 'Go back to the Smailert app and try again.';
        $('al-open').classList.add('hidden');
        return;
    }
    // Only our own app can take this address: the package name is part of it.
    $('al-open').href = `intent://login?code=${encodeURIComponent(code)}#Intent;scheme=smailert;package=com.smailert.app;end`;
    setTimeout(() => $('al-open').click(), 350); // some browsers want a real tap; the button stays
})();
