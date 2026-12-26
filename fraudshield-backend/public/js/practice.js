// practice.js — "Spot the Scam" game. Only .example domains used. No invented stats.

(async () => {
    if (!(await FS.init())) return;
    const $ = id => document.getElementById(id);

    // ---- Sample messages. All domains are .example. Labels indicate what the clues highlight.
    const MESSAGES = [
        {
            label: 'SMS', kind: 'scam',
            text: 'URGENT: Your SBI account is blocked. Verify now or lose access permanently: https://sbi-secure.example.com/verify?ref=293847',
            clues: ['sbi-secure.example.com', 'URGENT', 'blocked', 'permanently'],
            explanation: 'Real banks never send links to unblock your account by SMS. The domain is not SBI\'s real website. "URGENT" and "permanently" are pressure tactics.',
        },
        {
            label: 'Email', kind: 'safe',
            text: 'Hi, your FraudShield password was changed on 26 Dec 2026. If you did this, no action is needed. If not, reset your password at https://fraudshield.example.com/reset',
            clues: [],
            explanation: 'This is a standard security notification. The link goes to the same domain as the service, and there is no pressure to act urgently.',
        },
        {
            label: 'SMS', kind: 'scam',
            text: 'आपका Paytm Wallet बंद हो जाएगा। अभी KYC पूरी करें: https://paytm-kyc.example.com/update\n(Your Paytm Wallet will be closed. Complete KYC now.)',
            clues: ['paytm-kyc.example.com', 'अभी', 'बंद हो जाएगा'],
            explanation: 'Real Paytm KYC is never requested via SMS links. The domain is not Paytm\'s real site. The message creates urgency by threatening account closure.',
        },
        {
            label: 'Email', kind: 'scam',
            text: 'Congratulations! You have been selected for a ₹50,000 prize. Click the link within 24 hours to claim: https://claim-prize.example.com/win?token=abc123\n\nThis offer expires soon.',
            clues: ['claim-prize.example.com', '24 hours', 'expires soon', '₹50,000 prize'],
            explanation: 'Unsolicited prize emails are almost always scams. The random domain, tight deadline, and large amount are all red flags.',
        },
        {
            label: 'SMS', kind: 'safe',
            text: 'Your OTP for today\'s login is 847291. Valid for 10 minutes. Do not share this with anyone.',
            clues: [],
            explanation: 'This is a typical OTP message. It contains no link, mentions not sharing the code, and comes from a recognisable service action (login).',
        },
    ];

    // Shuffle by Fisher-Yates
    function shuffle(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    function highlightClues(text, clues) {
        if (!clues.length) return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        // Safety: escape HTML first, then highlight clues
        let escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        for (const clue of clues) {
            const esc = clue.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            // Replace literally (case-sensitive) — clues are known-safe strings
            escaped = escaped.split(esc).join(`<mark class="clue">${esc}</mark>`);
        }
        return escaped;
    }

    // ---- Personal best from localStorage (per-viewer convenience; not critical)
    let personalBest = 0;
    try { personalBest = parseInt(localStorage.getItem('prac-best') || '0', 10) || 0; } catch { /* ignore */ }

    function savePersonalBest(score) {
        if (score > personalBest) {
            personalBest = score;
            try { localStorage.setItem('prac-best', String(score)); } catch { /* ignore */ }
        }
    }

    // ---- Game state
    let round = [];
    let idx = 0;
    let score = 0;
    let answered = false;

    function startGame() {
        round = shuffle(MESSAGES).slice(0, 5);
        idx = 0;
        score = 0;
        answered = false;
        $('prac-game').style.display = '';
        $('prac-summary').style.display = 'none';
        showQuestion();
    }

    function showQuestion() {
        answered = false;
        const m = round[idx];
        $('prac-progress').textContent = `Question ${idx + 1} of ${round.length}`;
        const labelEl = $('prac-label');
        labelEl.textContent = m.label;
        labelEl.className = 'prac-label ' + m.label.toLowerCase();
        $('prac-msg').textContent = m.text;
        $('prac-feedback').style.display = 'none';
        $('prac-feedback').className = 'prac-feedback';
        $('prac-feedback').innerHTML = '';
        $('btn-next').style.display = 'none';
        $('btn-safe').disabled = false;
        $('btn-scam').disabled = false;
        $('btn-safe').style.borderColor = '';
        $('btn-safe').style.color = '';
        $('btn-scam').style.borderColor = '';
        $('btn-scam').style.color = '';
        $('prac-score-bar').textContent = score > 0 ? `Score: ${score}/${idx}` : '';
    }

    function answer(guess) {
        if (answered) return;
        answered = true;
        const m = round[idx];
        const correct = guess === m.kind;
        if (correct) score++;

        $('btn-safe').disabled = true;
        $('btn-scam').disabled = true;

        const fb = $('prac-feedback');
        fb.className = `prac-feedback ${correct ? 'correct' : 'wrong'}`;
        const header = document.createElement('strong');
        header.textContent = correct ? 'Correct!' : (guess === 'safe' ? 'That was a scam.' : 'That was safe.');
        fb.innerHTML = '';
        fb.appendChild(header);
        fb.appendChild(document.createElement('br'));
        fb.appendChild(document.createTextNode(' '));

        const expl = document.createElement('span');
        expl.textContent = m.explanation;
        fb.appendChild(expl);

        if (m.clues.length) {
            fb.appendChild(document.createElement('br'));
            const clueNote = document.createElement('em');
            clueNote.style.cssText = 'display:block;margin-top:10px;color:var(--note)';
            clueNote.textContent = 'Clues highlighted in the message.';
            fb.appendChild(clueNote);
            $('prac-msg').innerHTML = highlightClues(m.text, m.clues);
        }

        fb.style.display = 'block';
        $('btn-next').style.display = '';
        $('prac-score-bar').textContent = `Score: ${score}/${idx + 1}`;
    }

    function nextQuestion() {
        idx++;
        if (idx >= round.length) {
            showSummary();
        } else {
            showQuestion();
        }
    }

    function showSummary() {
        savePersonalBest(score);
        $('prac-game').style.display = 'none';
        $('prac-summary').style.display = '';
        $('sum-score').textContent = `${score}/${round.length}`;
        const pct = Math.round(score / round.length * 100);
        const labels = ['Keep practising', 'Good start', 'Well done', 'Excellent', 'Perfect'];
        const lbl = pct === 100 ? labels[4] : pct >= 80 ? labels[3] : pct >= 60 ? labels[2] : pct >= 40 ? labels[1] : labels[0];
        $('sum-label').textContent = lbl;
        const bestText = personalBest > 0 ? `Personal best: ${personalBest}/${round.length}` : '';
        $('sum-best').textContent = bestText;
    }

    $('btn-safe').addEventListener('click', () => answer('safe'));
    $('btn-scam').addEventListener('click', () => answer('scam'));
    $('btn-next').addEventListener('click', nextQuestion);
    $('btn-replay').addEventListener('click', startGame);

    startGame();
})();
