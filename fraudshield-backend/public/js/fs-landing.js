// js/fs-landing.js : wires the landing page.
document.addEventListener('DOMContentLoaded', () => {
  const { sphere, wordmark, dotIcon, ICONS } = FSScenes;

  // loader: first visit only
  const loader = document.getElementById('fs-loader');
  if (loader) {
    let shown = false;
    try { shown = sessionStorage.getItem('fs-loaded') === '1'; } catch { /* storage unavailable */ }
    if (shown) {
      loader.remove();
    } else {
      document.addEventListener('readystatechange', () => {
        if (document.readyState !== 'complete') return;
        setTimeout(() => {
          loader.classList.add('done');
          setTimeout(() => loader.remove(), 700);
        }, 400);
      });
      if (document.readyState === 'complete') {
        setTimeout(() => { loader.classList.add('done'); setTimeout(() => loader.remove(), 700); }, 400);
      }
      try { sessionStorage.setItem('fs-loaded', '1'); } catch { /* storage unavailable */ }
    }
  }

  // sphere
  const sphereCanvas = document.getElementById('sphere');
  if (sphereCanvas) {
    sphere(sphereCanvas, { nodes: [
      { label: 'URL STRUCTURE', lat: 34, lon: -38 }, { label: 'DNS', lat: 8, lon: -8 },
      { label: 'REDIRECTS', lat: 42, lon: 30 }, { label: 'TLS CERTIFICATE', lat: -14, lon: 44 },
      { label: 'DOMAIN AGE', lat: 18, lon: 96 }, { label: 'PAGE CONTENT', lat: -28, lon: 158 },
      { label: 'SENDER', lat: 30, lon: -140 }, { label: 'MESSAGE TEXT', lat: -6, lon: -92 } ] });
  }

  // scan stations
  const STATIONS = [
    ['link', 'URL structure', 'Lookalike letters, brand names buried in subdomains, raw IP hosts, the @ trick, random-looking names.', 14],
    ['dns', 'DNS', 'Does the name resolve? Short-lived records, missing mail policy, links pointing into private networks.', 21],
    ['route', 'Redirect chain', 'Every hop followed the way a browser would, down to the page you would really land on.', 38],
    ['lock', 'TLS certificate', 'Trust chain, name mismatch, expired or self-signed, or issued only hours ago.', 47],
    ['record', 'Domain registration', 'Asked live from the registry: how old the domain is, who registered it, whether it is on hold.', 68],
    ['page', 'Page behaviour', 'Password, card, OTP or Aadhaar fields, forms posting elsewhere, a brand the domain does not own.', 91] ];

  const stationsEl = document.getElementById('stations');
  if (stationsEl) {
    stationsEl.innerHTML = STATIONS.map(([i, h, p]) =>
      `<li class="station">${dotIcon(ICONS[i])}<h3 class="head h6">${h}</h3><p>${p}</p></li>`).join('');
  }

  const scanSection = document.querySelector('.scan');
  const stationsTrack = document.getElementById('stations');
  const risk = document.getElementById('risk');
  const ghost = document.querySelector('.scan-ghost');
  const beam = document.querySelector('.beam');

  if (scanSection && stationsTrack) {
    const st = [...stationsTrack.querySelectorAll('.station')];
    FSMotion.sideways(scanSection, stationsTrack, p => {
      let lit = -1;
      st.forEach((s, i) => { const on = s.getBoundingClientRect().left < innerWidth * .62; s.classList.toggle('is-on', on); if (on) lit = i; });
      if (risk) risk.textContent = String(lit < 0 ? 0 : STATIONS[lit][3]).padStart(2, '0');
      if (ghost) gsap.set(ghost, { x: innerWidth * .35 - p * ghost.offsetWidth });
      if (beam) gsap.set(beam, { x: -((p * 3) % 1) * 640 });
    });
  }

  // inbox dot grid
  const inboxGrid = document.getElementById('inbox-grid');
  if (inboxGrid) {
    const VERDICTS = ['', '', '', '', '', 'malicious', '', '', '', 'suspicious', '', '', '', '', '', 'legit'];
    const cols = Math.floor(inboxGrid.offsetWidth / 10) || 60;
    const total = cols * 24;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < total; i++) {
      const d = document.createElement('div');
      d.className = 'inbox-dot';
      const roll = Math.random();
      if (roll < .04) d.classList.add('malicious');
      else if (roll < .12) d.classList.add('suspicious');
      else if (roll < .60) d.classList.add('legit');
      frag.appendChild(d);
    }
    inboxGrid.style.gridTemplateColumns = `repeat(${cols}, 7px)`;
    inboxGrid.appendChild(frag);
  }

  // footer wordmark
  const markCanvas = document.getElementById('mark');
  if (markCanvas) wordmark(markCanvas, 'FRAUDSHIELD');

  FSMotion.init();
});
