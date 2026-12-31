// scripts/stamp.js: writes the ?v= number of every script and style sheet into the pages, taken from the file's content.
// Browsers keep these files for a year (see vercel.json), so a changed file needs a new number. `npm run stamp` after
// every change in public/js or public/css; tests/pages.test.js fails when it was forgotten.

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC = path.join(__dirname, '..', 'public');
// eslint-disable-next-line security/detect-unsafe-regex -- only our own pages, no nested repetition
const LINK = /((?:src|href)=")(\/?)((?:js|css)\/[^"?]+)(\?[^"]*)?(")/g;
const number = file => createHash('sha256').update(fs.readFileSync(path.join(PUBLIC, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 10);

/** The pages whose numbers are out of date, with the corrected text. */
function outdated() {
    const known = new Map(), of = file => known.get(file) || known.set(file, number(file)).get(file);
    return fs.readdirSync(PUBLIC).filter(f => f.endsWith('.html')).flatMap(page => {
        const before = fs.readFileSync(path.join(PUBLIC, page), 'utf8');
        const after = before.replace(LINK, (all, a, slash, file, old, b) => `${a}${slash}${file}?v=${of(file)}${b}`);
        return after === before ? [] : [{ page, after }];
    });
}

if (require.main === module) {
    const pages = outdated();
    for (const { page, after } of pages) fs.writeFileSync(path.join(PUBLIC, page), after);
    console.log(pages.length ? `New numbers in ${pages.map(p => p.page).join(', ')}` : 'All numbers are up to date.');
}

module.exports = { outdated };
