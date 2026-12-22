// Answers one step of a mission in the browser with the right answer found in the mission's own keys, then presses Check.
// Shared by tests/vp10-play-browser.e2e.mjs and tests/trial-browser.e2e.mjs.
const text = o => o.text.en;
export async function answerStep(page, mission, step) {
  const {type, payload, answer_key_ref: ref} = step.activity, key = mission.keys[ref];
  if (type === 'choose_one' || type === 'odd_one_out') {
    const opt = payload.options.find(o => o.id === key.correct_ids[0]);
    await page.getByRole('radio', {name: text(opt), exact: true}).check();
  } else if (type === 'true_false_why') {
    await page.locator('input[name=tf]').nth(key.answer ? 0 : 1).check();
    const why = payload.why_options.find(w => w.id === key.correct_why_id);
    await page.getByRole('radio', {name: text(why), exact: true}).check();
  } else if (type === 'order') {
    const byId = Object.fromEntries(payload.items.map(i => [i.id, text(i)]));
    for (const [i, id] of key.solution.order.entries()) {
      const name = byId[id];
      let j = (await page.locator('.mv2-order li > span:first-child').allInnerTexts()).indexOf(name);
      while (j > i) { await page.getByRole('button', {name: 'Move up: ' + name, exact: true}).click(); j--; }
    }
  } else if (type === 'sort') {
    const target = Object.fromEntries(payload.targets.map(t => [t.id, text(t)]));
    for (const [bin, ids] of Object.entries(key.solution.bins)) for (const id of ids) {
      const item = payload.items.find(i => i.id === id);
      // some item texts are the start of another item's text ("Repeat 5 move"), so pick the label whose own text is exactly the item
      const labels = page.locator('label').filter({has: page.locator('select')});
      const n = await labels.count();
      let hit = -1;
      for (let i = 0; i < n && hit < 0; i++) {
        const own = await labels.nth(i).evaluate(el => [...el.childNodes].filter(c => c.nodeType === 3 || (c.nodeType === 1 && c.tagName !== 'SELECT')).map(c => c.textContent).join('').trim());
        if (own === text(item)) hit = i;
      }
      await (hit >= 0 ? labels.nth(hit) : page.locator('label').filter({hasText: text(item)})).locator('select').first().selectOption({label: target[bin]});
    }
  } else if (type === 'reflect') {
    await page.getByRole('button', {name: 'Skip for now'}).click();
  } else throw new Error('no player for ' + type);
  await page.getByRole('button', {name: 'Check', exact: true}).click();
}

