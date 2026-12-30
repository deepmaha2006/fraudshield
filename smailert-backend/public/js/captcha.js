// captcha.js — image-selection CAPTCHA for auth forms.
// Fetches a challenge from /api/captcha and renders a 3×3 clickable icon grid.
// Usage:
//   SmailertCaptcha.load('container-id');   // fetch and render
//   SmailertCaptcha.result('container-id'); // returns {token, answer} or throws

(function () {
    'use strict';

    // containerId → { token, selected: Set<number> }
    const instances = {};

    // body comes from /api/captcha which only returns server-hardcoded SVG paths (lib/captcha.js ICONS).
    function mkSvg(body) {
        return '<svg viewBox="0 0 64 64" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">' + body + '</svg>';
    }

    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function renderChallenge(containerId, challenge) {
        const el = document.getElementById(containerId);
        if (!el) return;

        const state = { token: challenge.token, selected: new Set() };
        instances[containerId] = state;

        el.innerHTML = '';

        // Prompt
        const hdr = document.createElement('div');
        hdr.innerHTML =
            '<p class="sm-captcha-prompt">' + challenge.prompt + '</p>' +
            '<p class="sm-captcha-sub">Click each image that shows one</p>';
        el.appendChild(hdr);

        // 3×3 grid
        const grid = document.createElement('div');
        grid.className = 'sm-captcha-grid';
        grid.setAttribute('role', 'group');
        grid.setAttribute('aria-label', challenge.prompt);

        challenge.images.forEach(function (img, i) {
            const cell = document.createElement('div');
            cell.className = 'sm-captcha-cell';
            cell.setAttribute('role', 'checkbox');
            cell.setAttribute('aria-checked', 'false');
            cell.setAttribute('tabindex', '0');
            cell.setAttribute('aria-label', img.key);
            cell.innerHTML = mkSvg(img.svg) + '<span class="sm-captcha-cell-label">' + esc(img.key) + '</span>';

            function toggle() {
                if (state.selected.has(i)) {
                    state.selected.delete(i);
                    cell.classList.remove('selected');
                    cell.setAttribute('aria-checked', 'false');
                } else {
                    state.selected.add(i);
                    cell.classList.add('selected');
                    cell.setAttribute('aria-checked', 'true');
                }
            }

            cell.addEventListener('click', toggle);
            cell.addEventListener('keydown', function (e) {
                if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(); }
            });
            grid.appendChild(cell);
        });
        el.appendChild(grid);

        // Footer with refresh button
        const footer = document.createElement('div');
        footer.className = 'sm-captcha-footer';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sm-captcha-refresh';
        btn.innerHTML = '&#8635; New images';
        btn.addEventListener('click', function () { SmailertCaptcha.load(containerId); });
        footer.appendChild(btn);
        el.appendChild(footer);
    }

    var SmailertCaptcha = {
        load: function (containerId) {
            var el = document.getElementById(containerId);
            if (!el) return;
            instances[containerId] = null;
            el.innerHTML = '<div class="sm-captcha-loading"><span class="spinner"></span>Loading&hellip;</div>';
            fetch('/api/captcha', { credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (challenge) { renderChallenge(containerId, challenge); })
                .catch(function () {
                    var e = document.getElementById(containerId);
                    if (e) e.innerHTML = '<p class="sm-captcha-err">Could not load verification. Reload the page and try again.</p>';
                });
        },
        result: function (containerId) {
            var state = instances[containerId];
            if (!state || !state.token) throw new Error('Image verification not loaded. Reload the page.');
            if (state.selected.size === 0) throw new Error('Select the images matching the prompt, then try again.');
            return { token: state.token, answer: Array.from(state.selected) };
        },
    };

    window.SmailertCaptcha = SmailertCaptcha;
})();
