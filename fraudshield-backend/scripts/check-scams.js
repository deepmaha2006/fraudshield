// npm run check:scams : how well do the words alone separate scams from honest messages?
// The messages in tests/fixtures/messages.json are written by hand. This shows whether a change helps or
// breaks something. It is not a measure of accuracy on real phones.
const engine = require('../engine');
const { classify } = require('../engine/scams');
const messages = require('../tests/fixtures/messages.json');

const judge = m => engine.scoreSignals(engine.textSignals(m.text, { sender: m.sender, hosts: m.hosts }));
const rows = messages.map(m => ({ ...m, risk: judge(m), found: classify(m.text, { sender: m.sender, hosts: m.hosts }) }));
const missed = rows.filter(r => r.scam && r.risk < engine.VERDICT_SUSPICIOUS), wrong = rows.filter(r => !r.scam && r.risk >= engine.VERDICT_SUSPICIOUS);
const kinds = rows.filter(r => (r.rule && !r.found.found.some(f => f.rule.id === r.rule)) || (r.type && r.found.type.id !== r.type));
module.exports = { rows, missed, wrong, kinds };
if (require.main === module) {
    const n = rows.filter(r => r.scam).length;
    console.log(`Scams caught: ${n - missed.length} of ${n}. Honest messages left alone: ${rows.length - n - wrong.length} of ${rows.length - n}.`);
    for (const r of missed) console.log(`MISSED ${r.risk}  ${r.text}`);
    for (const r of wrong) console.log(`WRONG  ${r.risk}  ${r.found.found.map(f => f.rule.id)}  ${r.text}`);
    for (const r of kinds) console.log(`KIND   wanted ${r.rule || r.type}, got ${r.rule ? r.found.found.map(f => f.rule.id) || 'nothing' : r.found.type.id}  ${r.text}`);
    process.exitCode = missed.length || wrong.length || kinds.length ? 1 : 0;
}
