// Every element a page script looks up must exist in that page. A redesign once renamed the
// fields of the reset and confirmation pages, which silently broke both.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'public');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
const all = (re, s) => [...s.matchAll(re)].map(m => m[1]);

for (const page of fs.readdirSync(dir).filter(f => f.endsWith('.html'))) {
    test(`${page}: scripts and markup agree`, () => {
        const html = read(page);
        const refs = all(/(?:src|href)="\/?((?:js|css)\/[^"?]+)/g, html);
        for (const r of refs) assert.ok(fs.existsSync(path.join(dir, r)), `${r} is missing`);
        const scripts = refs.filter(r => /^js\/(?!vendor|fs-)/.test(r)).map(r => [r, read(r)]);
        const source = scripts.map(s => s[1]).join('\n');
        const known = new Set([...all(/\bid="([^"$]+)"/g, html + source), ...all(/\.id = '([^']+)'/g, source)]);
        for (const [name, js] of scripts) {
            if (name === 'js/core.js') continue; // shared: looks elements up defensively
            const missing = [...all(/\$\('([\w-]+)'\)/g, js), ...all(/getElementById\('([\w-]+)'\)/g, js)].filter(id => !known.has(id));
            assert.deepEqual([...new Set(missing)], [], `${name} looks for elements that ${page} does not have`);
        }
        if (/\bFS\./.test(source.replace(/^\/\/.*$/gm, ''))) assert.ok(refs.includes('js/core.js'), 'uses FS without loading core.js');
    });
}

test('settings and pairing forms send exactly the fields the API accepts', () => {
    // eslint-disable-next-line security/detect-non-literal-regexp -- fixed form ids below
    const names = (page, form) => all(/<(?:input|select|textarea)\b[^>]*\bname="([^"]+)"/g, new RegExp(`<form id="${form}"[\\s\\S]*?</form>`).exec(read(page))[0]).sort();
    assert.deepEqual(names('profile.html', 'profile-form'), ['fullName', 'phone']);
    assert.deepEqual(names('profile.html', 'password-form'), ['currentPassword', 'newPassword']);
    assert.deepEqual(names('profile.html', 'delete-form'), ['password']);
    assert.deepEqual(names('profile.html', 'prefs-form'), ['emailHighRisk']);
});

test('the Android download goes straight to the file that the release workflow uploads', () => {
    const name = /releases\/latest\/download\/([\w.-]+\.apk)"/.exec(read('integrations.html'))[1];
    assert.ok(fs.readFileSync(path.join(dir, '..', '..', '.github', 'workflows', 'build-apk.yml'), 'utf8').includes(name));
});

test('every kind of message in the filter is one that the engine knows', () => {
    const { labelOf } = require('../engine/scams');
    const kinds = all(/value="([a-z]+)"/g, read('detections.html').split('name="category"')[1].split('</select>')[0]);
    assert.ok(kinds.length > 10);
    for (const k of kinds) assert.ok(labelOf(k), k);
});

test('detection filters offer only values the API knows', () => {
    const api = fs.readFileSync(path.join(dir, '..', 'routes', 'soc.js'), 'utf8');
    for (const select of ['source']) {
        const html = read('detections.html').split(`name="${select}"`)[1].split('</select>')[0];
        const allowed = all(/'([a-z_]+)'/g, api.split('.filter(s => [')[1].split('].includes(s)')[0]);
        assert.deepEqual(all(/value="([^"]+)"/g, html).sort(), allowed.sort(), select);
    }
});

// Browsers keep scripts and styles for a year. A changed file with an old number would never arrive.
test('the ?v= numbers match the files (npm run stamp)', () => {
    assert.deepEqual(require('../scripts/stamp').outdated().map(p => p.page), []);
    const rule = JSON.parse(fs.readFileSync(path.join(dir, '..', 'vercel.json'), 'utf8')).headers.find(h => h.source === '/(css|js)/(.*)');
    assert.deepEqual(rule.has, [{ type: 'query', key: 'v' }], 'only files with a number may be kept');
    assert.match(rule.headers[0].value, /immutable/);
});

test('the team section: no inline handlers, own class names, photos without camera data', () => {
    const css = fs.readFileSync(path.join(dir, 'css', 'team.css'), 'utf8'), html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const part = html.split('id="team"')[1].split('</section>')[0];
    assert.ok(!/\son\w+=/.test(part), 'the security policy blocks inline handlers');
    assert.ok(part.indexOf('Deepesh Kumar Mahawar') < part.indexOf('Stuti Agrawal'));
    // .lens, .pass and others are used by other sections of this page
    for (const [, name] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.([a-z][\w-]*)/g)) assert.match(name, /^(team|tm|ta|btn|line)(-|$)/, `.${name} can change other sections`);
    for (const photo of ['deepesh', 'stuti']) {
        const jpg = fs.readFileSync(path.join(dir, 'team', `${photo}.jpg`));
        assert.ok(jpg.length <= 200 * 1024, `${photo}.jpg is over 200 KB`);
        assert.ok(!jpg.includes('Exif\0'), `${photo}.jpg carries camera data, which can hold a location`);
    }
});
