// ft-art.js : drawings for the coverage grid (12) and the everyday-scam cards (8). All SVG, moved by CSS in ft-tech.css.
window.FTArt = (() => {
  const s = (b, v = '0 0 120 90') => `<svg viewBox="${v}" aria-hidden="true">${b}</svg>`;
  const icons = {
    look: s(
      '<text x="18" y="62" class="t">p</text><text x="45" y="62" class="t swap1">a</text><text x="45" y="62" class="t swap2 hot">а</text><text x="72" y="62" class="t">y</text><path class="hot dash" d="M42 72h26"/>',
    ),
    mism: s(
      '<rect x="8" y="14" width="64" height="24" rx="6"/><path d="M18 26h42"/><path class="dash flow" d="M72 26h16v34H70"/><rect class="hot" x="40" y="52" width="32" height="24" rx="6"/><path class="hot" d="m50 58 12 12m0-12L50 70"/>',
    ),
    fresh: s(
      '<rect x="26" y="16" width="68" height="60" rx="8"/><path d="M26 34h68M42 10v12M78 10v12"/>' +
        [0, 1, 2, 3, 4, 5]
          .map(
            i =>
              `<rect class="cell-in" style="--i:${i}" x="${35 + (i % 3) * 18}" y="${42 + ((i / 3) | 0) * 15}" width="12" height="9" rx="2"/>`,
          )
          .join(''),
    ),
    cert: s(
      '<path d="M40 40V28a20 20 0 0 1 40 0v12" class="shackle"/><rect x="32" y="40" width="56" height="38" rx="8"/><path class="hot crack" d="m60 40-6 14 10 6-6 18"/>',
    ),
    hops: s(
      [0, 1, 2, 3]
        .map(
          i => `<circle class="${i > 2 ? 'hot ' : ''}pop" style="--i:${i}" cx="${16 + i * 29}" cy="${i % 2 ? 62 : 28}" r="9"/>`,
        )
        .join('') + '<path class="dash flow" d="m23 35 15 20m13 0 15-20m13 0 15 20"/>',
    ),
    otp: s(
      [0, 1, 2, 3]
        .map(
          i =>
            `<rect x="${10 + i * 26}" y="30" width="21" height="30" rx="5"/><circle class="fill hot key" style="--i:${i}" cx="${20.5 + i * 26}" cy="45" r="4"/>`,
        )
        .join(''),
    ),
    name: s(
      '<circle cx="34" cy="36" r="13"/><path d="M12 74c2-22 42-22 44 0"/><g class="mask-off hot"><path d="M66 28c14-8 26-8 40 0 0 26-6 38-20 46-14-8-20-20-20-46Z"/><path d="M76 42h7m7 0h7M79 58q7 6 14 0"/></g>',
    ),
    auth: s(
      '<rect x="14" y="18" width="92" height="54" rx="6"/><path d="m14 22 46 32 46-32"/><g class="stamp hot"><circle cx="88" cy="62" r="17"/><path d="m81 55 14 14m0-14L81 69"/></g>',
    ),
    reply: s(
      '<path d="M46 18 18 42l28 24V52c28 0 40 6 52 22-2-30-20-42-52-42Z"/><path class="hot dash flow" d="M66 14h38v26"/><path class="hot" d="m97 34 7 8 7-8"/>',
    ),
    apk: s(
      '<rect x="36" y="6" width="48" height="78" rx="9"/><path d="M54 14h12"/><g class="drop hot"><path d="M60 24v26m-10-9 10 10 10-10"/></g><path class="hot" d="M48 66h24"/>',
    ),
    lan: s(
      '<rect x="40" y="10" width="40" height="24" rx="5"/><rect x="8" y="56" width="32" height="22" rx="5"/><rect x="80" y="56" width="32" height="22" rx="5"/><path class="dash flow" d="M60 34v12H24v10m36-10h36v10"/><circle class="fill hot blink" cx="60" cy="22" r="4"/>',
    ),
    brand: s(
      '<path d="M14 74V38l22-18 22 18v36Z"/><path d="M28 74V54h16v20"/><g class="ghosty hot"><path d="M62 74V38l22-18 22 18v36Z" stroke-dasharray="4 5"/><path d="M76 74V54h16v20" stroke-dasharray="4 5"/></g>',
    ),
  };
  const cov = [
    ['look', 'Lookalike domains', 'Letters borrowed from another alphabet, or swapped for near twins.'],
    ['mism', 'Link text mismatch', 'The words show one site. The link opens another.'],
    ['fresh', 'New domains', 'Registered in the last 30 days, with no history.'],
    ['cert', 'Bad certificates', 'Self-signed, expired, mismatched or issued hours ago.'],
    ['hops', 'Redirect chains', 'Several owners between your tap and the final page.'],
    ['otp', 'OTP and card fields', 'Forms that collect one-time passwords or card numbers.'],
    ['name', 'Spoofed sender names', 'The name says bank. The address does not.'],
    ['auth', 'Failed SPF, DKIM, DMARC', 'Email authentication fails or is missing.'],
    ['reply', 'Reply-to diversion', 'Your answer goes to a different address.'],
    ['apk', 'App download lures', 'A message that asks you to install an APK.'],
    ['lan', 'Private network links', 'Addresses that point inside a home or office network.'],
    ['brand', 'Brand impersonation', 'A copy of a brand on a domain it does not own.'],
  ];
  const f = (c, b) => `<g fill="${c}" stroke="none">${b}</g>`,
    V = '0 0 360 240';
  const life = [
    [
      'Electricity cut tonight',
      'Your electricity will be disconnected tonight. Install AnyDesk and call our officer immediately.',
      s(
        '<path class="wire" d="M180 0v58"/><g class="swing">' +
          f('#0F1114', '<path d="M158 56h44v26h-44z"/>') +
          '<path class="bulb" d="M158 84c-34 22-30 84 22 88 52-4 56-66 22-88Z"/><path d="M168 86v34l12 12 12-12V86"/></g><path class="bolt" d="m286 92-28 50h22l-10 42 36-56h-22l12-36Z"/><path class="ray" d="M96 120H64m44 48-26 20M104 74 80 56"/>',
        V,
      ),
    ],
    [
      'Parcel on hold',
      'Delivery failed. Pay ₹25 today only to release your parcel: hxxp://parcel-fee[.]example/pay',
      s(
        '<g class="belt"><path d="M20 200h320"/><circle cx="60" cy="214" r="12"/><circle cx="140" cy="214" r="12"/><circle cx="220" cy="214" r="12"/><circle cx="300" cy="214" r="12"/></g><g class="ride">' +
          f('#fff', '<path d="M118 92h130v106H118z"/>') +
          '<path d="M118 92h130v106H118zM118 92l26-34h78l26 34M183 58v72"/><path d="M134 164h42m-42 14h26"/></g><g class="tag">' +
          f('#0F1114', '<rect x="232" y="44" width="92" height="44" rx="8"/>') +
          '<text x="250" y="74" class="lbl w">₹25</text></g>',
        V,
      ),
    ],
    [
      'KYC will expire',
      'Dear customer your KYC has expired. Account blocked today. Update now: hxxps://mybank.co.in.kyc-now[.]example',
      s(
        f('#fff', '<rect x="66" y="44" width="228" height="146" rx="16"/>') +
          '<rect x="66" y="44" width="228" height="146" rx="16"/><circle cx="120" cy="104" r="22"/><path d="M84 162c4-34 68-34 72 0M182 86h84M182 112h84M182 138h50"/><path class="scan" d="M54 60h252"/><g class="tick">' +
          f('#FF4B14', '<circle cx="288" cy="178" r="28"/>') +
          '<path class="w" d="M288 162v18m0 11v1"/></g>',
        V,
      ),
    ],
    [
      'Digital arrest call',
      'This is the police cyber cell. You are under digital arrest. Transfer the penalty within 2 hours.',
      s(
        f('#0F1114', '<rect x="60" y="30" width="240" height="166" rx="16"/>') +
          f('#1A1AE6', '<rect x="72" y="42" width="216" height="118" rx="8"/>') +
          f(
            '#fff',
            '<circle cx="180" cy="88" r="20"/><path d="M136 160c0-54 88-54 88 0Z"/><path d="M152 80c6-22 50-22 56 0l6 4h-68Z"/>',
          ) +
          '<circle class="ring r1" cx="180" cy="178" r="11"/><circle class="ring r2" cx="180" cy="178" r="11"/>' +
          f('#FF4B14', '<circle cx="180" cy="178" r="11"/><circle class="blink" cx="272" cy="56" r="6"/>'),
        V,
      ),
    ],
    [
      'UPI collect request',
      'You received ₹5,000 cashback! Enter your UPI PIN to accept.',
      s(
        f('#fff', '<rect x="120" y="16" width="120" height="208" rx="18"/>') +
          '<rect x="120" y="16" width="120" height="208" rx="18"/><path d="M164 28h32"/><text x="180" y="86" text-anchor="middle" class="lbl">₹5,000</text>' +
          f('#0A7A3D', '<rect x="138" y="106" width="84" height="26" rx="13"/>') +
          '<text x="180" y="124" text-anchor="middle" class="lbl s w">Receive</text><g class="coins">' +
          [0, 1, 2].map(i => f('#FFC247', `<circle class="coin" style="--i:${i}" cx="208" cy="168" r="15"/>`)).join('') +
          '</g><path class="dash flow" d="M240 168h86m-12-10 12 10-12 10"/>',
        V,
      ),
    ],
    [
      'Part-time job',
      'Earn from home! Guaranteed returns ₹8,000 daily. Pay registration refund today only.',
      s(
        '<path d="M140 78V56h80v22"/>' +
          f('#fff', '<rect x="84" y="78" width="192" height="116" rx="12"/>') +
          '<rect x="84" y="78" width="192" height="116" rx="12"/><path d="M84 124h192M168 114h24v22h-24z"/>' +
          [0, 1, 2, 3]
            .map(
              i =>
                `<g class="note" style="--i:${i}">${f('#0A7A3D', `<rect x="${106 + i * 40}" y="40" width="30" height="18" rx="3"/>`)}</g>`,
            )
            .join(''),
        V,
      ),
    ],
    [
      'Wedding invite APK',
      'You are invited! Open the wedding card: hxxps://shaadi-card[.]example/invite.apk',
      s(
        '<g class="card-up">' +
          f('#fff', '<rect x="112" y="34" width="136" height="110" rx="6"/>') +
          '<rect x="112" y="34" width="136" height="110" rx="6"/><path d="M180 92c-34-22-14-44 0-26 14-18 34 4 0 26Z"/><text x="180" y="126" text-anchor="middle" class="lbl s">invite.apk</text></g>' +
          f('#FFC247', '<path d="M84 104v98h192v-98l-96 62Z"/>') +
          '<path d="M84 104v98h192v-98l-96 62Zm0 98 72-52m120 52-72-52"/>',
        V,
      ),
    ],
    [
      'You won a prize',
      'Congratulations winner! Claim your lottery prize immediately. Share OTP to verify.',
      s(
        '<g class="wob">' +
          f('#fff', '<path d="M52 72h256v32a18 18 0 0 0 0 36v32H52v-32a18 18 0 0 0 0-36Z"/>') +
          '<path d="M52 72h256v32a18 18 0 0 0 0 36v32H52v-32a18 18 0 0 0 0-36Z"/><path stroke-dasharray="6 8" d="M232 78v88"/>' +
          [0, 1, 2]
            .map(
              i =>
                `<g class="reel" style="--i:${i}">${f('#0F1114', `<rect x="${82 + i * 46}" y="96" width="38" height="52" rx="6"/>`)}<text x="${101 + i * 46}" y="131" text-anchor="middle" class="lbl w">7</text></g>`,
            )
            .join('') +
          '<path d="m262 104 7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2Z"/></g>',
        V,
      ),
    ],
  ];
  return { icons, cov, life };
})();
