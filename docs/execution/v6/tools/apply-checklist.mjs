// Adds section H to the owner checklist. Run from the root of the repository: node docs/execution/v6/tools/apply-checklist.mjs
// Safe to run twice, and on a repository where kit v6.0 was applied. It stops without writing anything when a file does not look as expected.
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const root = process.argv[2] || process.cwd();
const files = {list: 'docs/execution/OWNER_REQUESTS_CHECKLIST.md', owner: 'docs/execution/OWNER_NEEDED.md', count: 'scripts/owner-requests-count.mjs'};
const text = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, readFileSync(join(root, f), 'utf8')]));
const need = (ok, why) => { if (!ok) { console.error('STOP, nothing was written: ' + why); process.exit(1); } };

const section = readFileSync(new URL('../data/section_H.md', import.meta.url), 'utf8');
if (!text.list.includes('\n## H. ')) {
  const f = text.list.indexOf('\n## F. Owner items');
  need(f > 0, 'section F was not found in the checklist');
  text.list = text.list.slice(0, f + 1) + section + '\n' + text.list.slice(f + 1);
} else {
  // Section H of v6.0 is there: keep its rows with their state and proof, and add only the rows that are missing.
  const from = text.list.indexOf('\n## H. ') + 1, end = text.list.indexOf('\n## ', from), stop = end < 0 ? text.list.length : end;
  let part = text.list.slice(from, stop).replace('upgrade kit v6.0', 'upgrade kit v6.1').replace('Specs and prompts are in', 'Phases, steps and specs are in');
  const rows = [...section.matchAll(/^\| (H\d+) \|.*$/gm)].filter(r => !new RegExp(`^\\| ${r[1]} \\|`, 'm').test(part)).map(r => r[0]);
  const tail = [...part.matchAll(/^\| H\d+ \|.*$/gm)].pop();
  need(tail, 'section H has no rows');
  if (rows.length) { const at = tail.index + tail[0].length; part = part.slice(0, at) + '\n' + rows.join('\n') + part.slice(at); }
  text.list = text.list.slice(0, from) + part + text.list.slice(stop);
}
const a7 = text.list.match(/^\| A7 \|.*$/m);
need(a7, 'row A7 was not found');
if (!a7[0].includes('replaced on 2026-12-24')) text.list = text.list.replace(a7[0], () => '| A7 | Plans and prices (first version: Free, Child, Family) | PARTIAL | built in #97 and replaced on 2026-12-24 by the plans of H1; closed by VP-12 and VP-14 |');

const owner = [
  ['O21', 'Review the new plans before selling: the sibling discount (40% is a starting value), the refund text, the numbers on the main USAM site', 'Business decision', 'The seed values; payments stay closed', '`docs/execution/v6/owner/DECISIONS_AND_BANK.md`'],
  ['O22', 'Ask a lawyer about children\'s data (Law 151): licence, form of consent, server abroad, a live AI provider', 'Legal', 'Azouz works with rules; the live provider stays OFF', 'same file'],
  ['O23', 'Ask Bank of Alexandria: USD on the merchant account, settlement, card country, currency conversion, partial refunds', 'Only the owner talks to the bank', 'EGP in Egypt, USD price shown elsewhere; payments stay closed', 'same file'],
  ['O24', 'Send the files of the B2C part', 'Only the owner has them', 'No work on that part', 'chat'],
];
text.owner = text.owner.replaceAll('v6/14_OWNER_DECISIONS_AND_BANK.md', 'v6/owner/DECISIONS_AND_BANK.md');   // the place in v6.0
const last = [...text.owner.matchAll(/^\| O\d+ \|.*$/gm)].pop();
need(last, 'no owner item was found');
const fresh = owner.filter(r => !new RegExp(`^\\| ${r[0]} \\|`, 'm').test(text.owner));
for (const r of owner) { const row = text.owner.match(new RegExp(`^\\| ${r[0]} \\|.*$`, 'm')); need(!row || row[0].includes(r[1]), r[0] + ' is already used for something else: take the next free numbers here and in data/section_H.md'); }
if (fresh.length) { const at = last.index + last[0].length; text.owner = text.owner.slice(0, at) + '\n' + fresh.map(r => `| ${r.join(' | ')} |`).join('\n') + text.owner.slice(at); }

if (!text.count.includes('[A-FH]')) {
  need(text.count.split('[A-F]').length === 2, 'the row pattern of the counter changed');
  text.count = text.count.replace('[A-F]', '[A-FH]');
}
for (const [k, f] of Object.entries(files)) writeFileSync(join(root, f), text[k]);
console.log('done: section H, A7, O21 to O24, the counter');
