// team.js: "The two of us" on the home page.
// The photos first appear as a grid of dots, then a line scans them. Afterwards the dots are a lens under the pointer.
// Without this file, or with motion switched off, the section is complete and stands still.

(() => {
    const team = document.getElementById('team'), two = team.querySelector('.team-two'), pics = [...team.querySelectorAll('.tm-pic')];
    const still = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const STEP = 7; // distance of the dots, in pixels

    /** The photo as dots: the brighter the place, the larger the dot. Cut like object-fit: cover at 50% 30%. */
    function dots(pic) {
        const img = pic.querySelector('img'), canvas = pic.querySelector('canvas');
        const w = pic.clientWidth, h = pic.clientHeight, sharp = Math.min(devicePixelRatio || 1, 2);
        if (!w || !img.naturalWidth) return;
        const cols = Math.ceil(w / STEP), rows = Math.ceil(h / STEP);
        const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / k, sh = h / k;
        const small = Object.assign(document.createElement('canvas'), { width: cols, height: rows }).getContext('2d', { willReadFrequently: true });
        small.drawImage(img, (img.naturalWidth - sw) * .5, (img.naturalHeight - sh) * .3, sw, sh, 0, 0, cols, rows);
        const px = small.getImageData(0, 0, cols, rows).data;
        canvas.width = w * sharp; canvas.height = h * sharp;
        const c = canvas.getContext('2d');
        c.scale(sharp, sharp);
        c.fillStyle = '#0f1114'; c.fillRect(0, 0, w, h);
        c.fillStyle = pic.dataset.dots; c.beginPath();
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
            const i = (y * cols + x) * 4, light = (px[i] * .3 + px[i + 1] * .59 + px[i + 2] * .11) / 255, r = Math.sqrt(light) * STEP * .56;
            if (r < .7) continue;
            const cx = (x + .5) * STEP, cy = (y + .5) * STEP;
            c.moveTo(cx + r, cy); c.arc(cx, cy, r, 0, 7);
        }
        c.fill();
    }

    /** Resolves when the photo is there, or cannot come: then the initials stay. */
    const ready = pic => {
        const img = pic.querySelector('img');
        img.loading = 'eager';
        return img.decode().then(() => dots(pic)).catch(() => { img.hidden = true; pic.querySelector('canvas').hidden = true; });
    };

    function follow(pic) {
        pic.addEventListener('pointermove', e => {
            if (e.pointerType !== 'mouse' || still() || pic.classList.contains('ta-scan')) return;
            const r = pic.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, s = pic.style;
            s.setProperty('--x', `${x}px`); s.setProperty('--y', `${y}px`);
            s.setProperty('--ry', `${(x / r.width - .5) * 9}deg`); s.setProperty('--rx', `${(.5 - y / r.height) * 9}deg`);
            pic.classList.add('ta-lens');
        });
        pic.addEventListener('pointerleave', () => { pic.classList.remove('ta-lens'); pic.style.setProperty('--rx', '0deg'); pic.style.setProperty('--ry', '0deg'); });
        pic.querySelector('.tm-line').addEventListener('animationend', () => pic.classList.remove('ta-scan'));
    }

    pics.forEach(follow);
    const move = !still();
    if (move) { team.classList.add('ta-wait'); pics.forEach(p => p.classList.add('ta-scan')); }

    // Photos are fetched shortly before they are needed, the scan starts when they are well in view.
    const loaded = new Promise(done => {
        new IntersectionObserver((seen, watch) => { if (seen.some(e => e.isIntersecting)) { watch.disconnect(); done(Promise.all(pics.map(ready))); } }, { rootMargin: '900px 0px' }).observe(two);
    });
    if (move) {
        new IntersectionObserver((seen, watch) => {
            if (!seen.some(e => e.isIntersecting)) return;
            watch.disconnect();
            loaded.then(() => { team.classList.remove('ta-wait'); team.classList.add('ta-met'); });
        }, { rootMargin: '0px 0px -22% 0px' }).observe(two);
    }
    new IntersectionObserver(([e]) => team.classList.toggle('ta-live', e.isIntersecting)).observe(two);

    let wide = innerWidth, wait;
    addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(wait); wait = setTimeout(() => pics.forEach(p => { if (p.querySelector('img').complete) dots(p); }), 250); });
})();
