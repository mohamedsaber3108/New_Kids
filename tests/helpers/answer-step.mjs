// Answers one step of a mission in the browser with the right answer found in the mission's own keys, then presses Check.
// Works in both players: the first one (dropdown lists) and the one of the flag PLAYER_V3 (cards; Check, then Next). The page must be in English.
const text = o => o.text.en;
const RIGHT = ['order', 'timeline', 'rank', 'parsons'], BUILD = ['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build'];

// some item texts are the start of another item's text ("Repeat 5 move"), so the one whose own text is exactly the item is taken
async function listOf(page, name) {
  const labels = page.locator('label').filter({has: page.locator('select')});
  const own = await labels.evaluateAll(all => all.map(el => [...el.childNodes].filter(c => c.nodeType === 3 || c.tagName !== 'SELECT').map(c => c.textContent).join('').trim()));
  const hit = own.indexOf(name.trim());
  if (hit < 0) throw new Error('no list for ' + name);
  return labels.nth(hit).locator('select').first();
}
async function card(scope, name) {
  const all = scope.locator('.mv3-card'), texts = await all.evaluateAll(list => list.map(el => [...el.children].filter(c => !c.className).map(c => (c.firstChild?.nodeType === 3 ? c.firstChild.textContent : c.textContent)).join('').trim()));
  const hit = texts.indexOf(name.trim());
  if (hit < 0) throw new Error('no card for ' + name + ' in ' + JSON.stringify(texts));
  return all.nth(hit);
}

export async function answerStep(page, mission, step) {
  const {type, payload, answer_key_ref: ref} = step.activity, key = mission.keys[ref];
  const cards = await page.locator('.mv3').count() > 0;
  const radio = async (list, id) => page.getByRole('radio', {name: text(list.find(o => o.id === id)), exact: true}).check();
  if (type === 'choose_one' || type === 'odd_one_out') await radio(payload.options, key.correct_ids[0]);
  else if (type === 'choose_many') for (const id of key.correct_ids) await page.getByRole('checkbox', {name: text(payload.options.find(o => o.id === id)), exact: true}).check();
  else if (type === 'choose_with_reason') { await radio(payload.options, key.correct_id); await radio(payload.reasons, Object.keys(key.reason_quality).find(k => key.reason_quality[k] === 'strong')); }
  else if (type === 'true_false_why') {
    await page.locator('input[name=tf]').nth(key.answer ? 0 : 1).check();
    await radio(payload.why_options, key.correct_why_id);
  } else if (RIGHT.includes(type)) {
    const list = cards ? '.mv3-order-text' : '.mv2-order li > span:first-child';
    for (const [i, id] of key.solution.order.entries()) {
      const name = text(payload.items.find(x => x.id === id));
      let j = (await page.locator(list).allInnerTexts()).indexOf(name);
      while (j > i) { await page.getByRole('button', {name: 'Move up: ' + name, exact: true}).click(); j--; }
    }
  } else if (type === 'sort' || type === 'categorize_table') {
    for (const [bin, ids] of Object.entries(key.solution.bins)) for (const id of ids) {
      const name = text(payload.items.find(i => i.id === id));
      if (!cards) { await (await listOf(page, name)).selectOption(bin); continue; }
      await (await card(page.locator('.mv3-tray'), name)).click();
      await page.locator(`.mv3-bin[data-drop="${bin}"] .mv3-drop`).click();
    }
  } else if (type === 'match') {
    for (const [a, b] of key.solution.pairs) {
      const name = text(payload.items.find(i => i.id === a));
      if (!cards) { await (await listOf(page, name)).selectOption(b); continue; }
      const left = await card(page.locator('.mv3-match > div').first(), name);
      if (await left.getAttribute('aria-pressed') !== 'true') await left.click(); // after a pair the next card is already chosen
      await (await card(page.locator('.mv3-match > div').last(), text(payload.targets.find(t => t.id === b)))).click();
    }
  } else if (BUILD.includes(type)) {
    for (const [i, id] of key.solution.entries()) {
      if (cards) await (await card(page.locator('.mv3-tray'), text(payload.palette.find(p => p.id === id)))).click();
      else await page.locator('.mv2-fields select').nth(i).selectOption(id);
    }
  } else if (type === 'estimate') await page.locator('.mv2-fields input[type=number]').fill(String(key.target));
  else if (type === 'cloze') for (const [i, f] of payload.fields.entries()) await page.locator('.mv2-fields input').nth(i).fill([key.blanks[f.id]].flat()[0]);
  else if (type === 'predict_output') await page.locator('.mv2-fields textarea').fill(key.hidden_tests[0].expected);
  else if (type === 'reflect') await page.getByRole('button', {name: 'Skip for now'}).click();
  else throw new Error('no player for ' + type);
  await page.getByRole('button', {name: 'Check', exact: true}).click();
  if (cards && type !== 'reflect') await page.getByRole('button', {name: 'Next', exact: true}).click({timeout: 8000});
}
