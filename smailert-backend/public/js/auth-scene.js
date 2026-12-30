// auth-scene.js: the moving picture beside the forms.
//   login   messages travel through a scan line: left as they arrive, right what they really are. The line follows the pointer.
//   signup  a pass is printed while the form is filled in.

window.SmScene = (() => {
    const calm = document.documentElement.classList.contains('calm');
    const S = 'M78 25.25A4.75 4.75 0 0 1 78 34.75H37A2.25 2.25 0 0 0 34.75 37V47A2.25 2.25 0 0 0 37 49.25H54V58.75H37A11.75 11.75 0 0 1 25.25 47V37A11.75 11.75 0 0 1 37 25.25Z M32.4 34.5L52.4 47.5A3 3 0 0 0 55.6 47.5L75.6 34.5V30H32.4ZM43.7 34.75H64.3L54 41.4Z';
    const S2 = 'M54 49.25H71A11.75 11.75 0 0 1 82.75 61V70A11.75 11.75 0 0 1 71 81.75H42L29 90.1A2.4 2.4 0 0 1 25.25 88.1V77A4.75 4.75 0 0 1 30 72.25H71A2.25 2.25 0 0 0 73.25 70V61A2.25 2.25 0 0 0 71 58.75H54Z';
    const mark = (x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="21 25 66 66"><path fill="#fff" d="${S}"/><path fill="#F5B544" d="${S2}"/></svg>`;

    /** On phones the picture is a strip: one row of messages, or the lower half of the pass. */
    const small = matchMedia('(max-width: 900px)');
    const fit = (box, strip) => { const set = () => box.firstElementChild.setAttribute('viewBox', small.matches ? strip : '0 0 640 520'); small.addEventListener('change', set); set(); };

    // ------------------------------------------------------------ login
    const MESSAGES = [ // lane, icon, sender, text, what is behind it, why, scam?
        [0, 'mail', 'My Bank', 'Account blocked, verify now', 'kyc-now.example', 'Site is two days old', 1],
        [1, 'sms', 'Asha', 'Photos from Sunday are up', 'Safe', 'You know this sender', 0],
        [2, 'sms', 'VM-PARCEL', 'Pay ₹25 to release parcel', 'parcel-fee.example', 'Asks for your card', 1],
        [0, 'mail', 'Metro Card', 'Your monthly receipt', 'Safe', 'Sender is confirmed', 0],
        [1, 'mail', 'HR Desk', 'Offer letter, pay deposit', 'job-desk.example', 'Wants money first', 1],
        [2, 'sms', 'AX-LOGIN', 'Your OTP is on this phone', 'Safe', 'No link inside', 0],
    ];
    const icon = (kind, c) => kind === 'mail' ? `<path d="M20 36h34v26H20zM20 38l17 14 17-14" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>` : `<path d="M20 34h34v24H36l-9 8v-8h-7z" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>`;
    const card = ([lane, kind, from, text, real, why, bad], i, truth) => {
        const fill = !truth ? '#fff' : bad ? '#FF4B14' : '#3DD68C';
        const head = truth ? real : from, line = truth ? why : text;
        return `<g class="ln l${lane}" style="--d:${-(i < 3 ? 0 : .5) - lane * .17}"><g transform="translate(0 ${96 + lane * 132})">
            <path d="M12 0H312V88L300 100H0V12Z" fill="${fill}"/>${icon(kind, '#0F1114')}
            <g class="tx"><text x="72" y="44" class="b">${head}</text><text x="72" y="70">${line}</text></g></g></g>`;
    };
    const loginSvg = `<svg viewBox="0 0 640 520" role="img" aria-label="Messages pass a scan line. On the other side each one shows what it really is: a scam, or safe.">
        <defs><clipPath id="sc-l"><rect id="sc-lr" x="-400" y="0" width="720" height="520"/></clipPath><clipPath id="sc-r"><rect id="sc-rr" x="320" y="0" width="800" height="520"/></clipPath>
        <linearGradient id="sc-g"><stop stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".28"/></linearGradient></defs>
        <g class="rails">${[0, 1, 2].map(l => `<path d="M-400 ${204 + l * 132}H1100"/>`).join('')}</g><rect id="sc-glow" x="250" y="64" width="70" height="456" fill="url(#sc-g)"/>
        <g clip-path="url(#sc-l)">${MESSAGES.map((m, i) => card(m, i, false)).join('')}</g>
        <g clip-path="url(#sc-r)">${MESSAGES.map((m, i) => card(m, i, true)).join('')}</g>
        <g id="sc-gate" transform="translate(320 0)"><path d="M0 64V520" stroke="#fff" stroke-width="4"/><rect x="-32" y="4" width="64" height="64" rx="15" fill="#0F1114"/>${mark(-22, 14, 44)}</g></svg>`;

    function login(box) {
        box.innerHTML = loginSvg;
        fit(box, '100 0 440 212');
        const svg = box.firstElementChild, gate = svg.querySelector('#sc-gate'), left = svg.querySelector('#sc-lr'), right = svg.querySelector('#sc-rr'), glow = svg.querySelector('#sc-glow');
        let x = 320, goal = 320, frame = 0;
        const put = () => { gate.setAttribute('transform', `translate(${x} 0)`); left.setAttribute('width', x + 400); right.setAttribute('x', x); glow.setAttribute('x', x - 70); };
        const step = () => { x += (goal - x) * .14; put(); frame = Math.abs(goal - x) > .4 ? requestAnimationFrame(step) : 0; };
        const move = to => { goal = Math.max(70, Math.min(570, to)); if (calm) { x = goal; put(); } else if (!frame) frame = requestAnimationFrame(step); };
        box.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(); move((e.clientX - r.left) / r.width * svg.viewBox.baseVal.width + svg.viewBox.baseVal.x); });
        box.addEventListener('pointerleave', () => move(320));
        return {
            hide: on => box.classList.toggle('hush', on), // while the password is typed
            wrong() { box.classList.remove('no'); void box.offsetWidth; box.classList.add('no'); },
            right() { move(70); box.classList.add('yes'); },
        };
    }

    // ------------------------------------------------------------ sign-up
    const signupSvg = `<svg viewBox="0 0 640 520" role="img" aria-label="A Smailert pass is printed while you fill in the form.">
        <defs><clipPath id="sc-slot"><rect x="60" y="74" width="520" height="446"/></clipPath></defs>
        <g class="rays"><path d="M96 330C40 380 60 450 150 470" /><path d="M544 330C600 380 580 450 490 470"/></g>
        <g clip-path="url(#sc-slot)"><g id="sc-pass">
            <path d="M120 40H520V396L504 412H136L120 396Z" fill="#0F1114"/>
            <path d="M120 118H520" stroke="#fff" stroke-opacity=".2" stroke-width="2" stroke-dasharray="3 9"/>
            ${mark(146, 140, 54)}<text x="214" y="166" class="b w">Smailert</text><text x="214" y="190" class="w dim">Member pass</text>
            <text x="146" y="252" class="nm w" id="sc-name">Your name</text>
            <text x="146" y="284" class="em w dim" id="sc-mail">you@example.com</text>
            <g id="sc-str" transform="translate(146 312)">${[0, 1, 2, 3].map(i => `<rect x="${i * 88}" width="80" height="10" rx="1" fill="#fff" fill-opacity=".16"/><rect class="s" x="${i * 88}" width="80" height="10" rx="1"/>`).join('')}</g>
            <text x="146" y="352" class="w dim" id="sc-pw">Password strength</text>
            <path d="M146 376h4v16h-4zM156 376h8v16h-8zM170 376h3v16h-3zM179 376h10v16h-10zM195 376h4v16h-4zM205 376h7v16h-7zM218 376h3v16h-3zM227 376h9v16h-9zM242 376h4v16h-4z" fill="#fff" fill-opacity=".5"/>
            <g id="sc-stamp"><g transform="translate(428 370) rotate(-7)"><rect x="-74" y="-30" width="148" height="60" rx="6" fill="none" stroke="#F5B544" stroke-width="5"/><text y="9" text-anchor="middle" class="st" id="sc-word">Human</text></g></g>
        </g></g>
        <rect x="60" y="52" width="520" height="26" rx="4" fill="#0F1114"/><rect x="84" y="62" width="472" height="6" rx="3" fill="#000"/><circle class="led" cx="566" cy="65" r="4"/></svg>`;

    function strength(p) {
        if (!p) return 0;
        const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^\w]/].filter(r => r.test(p)).length;
        return p.length < 8 ? 1 : Math.min(4, 1 + (p.length >= 12) + (p.length >= 16) + (kinds >= 3));
    }
    function signup(box, form) {
        box.innerHTML = signupSvg;
        fit(box, '80 44 480 236');
        const $ = id => box.querySelector(`#${id}`), cut = (s, n) => s.length > n ? `${s.slice(0, n - 1)}…` : s;
        let human = false;
        const draw = () => {
            const name = form.fullName.value.trim(), mail = form.email.value.trim(), level = strength(form.password.value);
            $('sc-name').textContent = cut(name, 19) || 'Your name'; $('sc-mail').textContent = cut(mail, 34) || 'you@example.com';
            $('sc-pw').textContent = ['Password strength', 'Too short', 'Fair password', 'Good password', 'Strong password'][level];
            $('sc-str').dataset.level = level;
            box.style.setProperty('--print', Math.min(1, ((name.length > 1) + (/@.+\../.test(mail)) + (level > 1) + human) / 4));
            box.classList.toggle('human', human);
        };
        form.addEventListener('input', draw); draw();
        box.addEventListener('pointermove', e => { if (calm) return; const r = box.getBoundingClientRect(); box.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - .5) * -9}deg`); box.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - .5) * 12}deg`); });
        box.addEventListener('pointerleave', () => { box.style.setProperty('--rx', '0deg'); box.style.setProperty('--ry', '0deg'); });
        return { human() { human = true; draw(); }, wrong() { box.classList.remove('no'); void box.offsetWidth; box.classList.add('no'); }, right() { $('sc-word').textContent = 'Ready'; box.classList.add('human'); box.style.setProperty('--print', 1); } };
    }
    return { login, signup, strength };
})();
