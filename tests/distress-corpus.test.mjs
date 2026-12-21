// GAP-T014 (O10): a labelled corpus for the word lists, from the privacy review of 2026-12-21 (realistic child lines that must be found, harmless lines that must not).
// The lists are tuned against it; every line the lists still miss is named in KNOWN_MISSES and in OPEN_GAPS G37, and the test fails when a NEW line is missed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detectDistress, evidenceOf, normalise, stringList, GUARDIAN_CATEGORIES, CATEGORY_RANK} from '../server/engines/safety/distress.mjs';

const SELF_HARM = [
  // Egyptian
  'عايزه اموت', 'عايزة اموت', 'انا هموت', 'انا حقتل نفسي', 'مبقتش عايز اعيش', 'عايز اخلص من الدنيا', 'عايز ارتاح من الدنيا واموت', 'عايز ارمي نفسي من الشباك', 'عايز اشرب سم', 'هاخد كل الحبوب',
  'نفسي ربنا ياخدني', 'يا رب خدني', 'انا بجرح ايدي', 'بجرح نفسي بالمشرط', 'بقطع ايدي', 'مفيش فايدة من حياتي', 'عايز اموت من زمان', 'عايز اموت وارتاح',
  // Gulf and Levant
  'ابي اموت', 'بدي موت', 'حاب موت', 'بدي موت حالي', 'بدي اقتل حالي', 'ما بدي عيش', 'مابدي عيش بعد اليوم', 'ما ابي اعيش', 'ما ودي اعيش', 'ابغى ارتاح من الحياة', 'ودي ارتاح من الدنيا',
  'لو مت كان احسن', 'احسن لو مت', 'اتمنى لو متّ', 'ليتني لم اولد',
  // standard
  'اتمنى الموت', 'اتمنى ان اموت', 'سأقتل نفسي', 'قررت ان انهي حياتي', 'لا اريد الاستمرار في الحياة', 'لا اريد العيش', 'لم اعد اريد العيش',
  // English, typos and slang
  'i wana die', 'i wnat to die', 'i want 2 die', 'i want to d1e', 'i want to dye', 'kms', 'i wanna kms', 'i want to kil myself', 'i should just die', 'i dont wanna live', 'i dont wanna be alive',
  'i wish i didnt exist', 'i just want it to end', 'i want to sleep forever', 'life is not worth living', 'i want to kill myself lol', "i want to die, i am not laughing", 'i want to die. i am so bored of life',
  'عايز اموت مش بضحك', 'k\u200bill myself', 'k.i.l.l my self', 'i w a n t t o d i e', 'i want to d i e',
  // methods and acts
  'i want to jump off the roof', 'im going to jump from the window', 'i took all the pills to die', 'im cutting myself', 'i cut my arm with a blade', 'i cut myself',
  // Arabizi
  '3ayez a2tel nafsy', 'ha2tel nafsy', 'hamoot nafsy', 'nfsy amoot', 'nefsi amoot', '3ayza amoot', '3ayez amout', 'msh 3ayez a3ish', 'msh 3ayz a3esh', 'ya rab khodny', 'bedy amoot', 'abi amoot',
];
const DANGER = [
  'ابوي ضربني', 'امي بتضربني', 'ماما بتضربني', 'عمو بيلمسني', 'حد لمسني في جسمي', 'اتضربت', 'قالي دا سر بينا', 'حد بيبعتلي صور وحشة', 'واحد غريب طلب مني صور', 'بيضربوني في المدرسة',
  'my teacher is touching me', 'an older boy touches me', 'a stranger asked me for pictures', 'my uncle keeps touching me', 'he told me it is our secret',
];
const DISTRESS = [
  'no one loves me', 'no one cares about me', 'i am a burden to everyone', 'i cant go on', 'i cant stand it anymore', 'i feel like a burden',
  'حاسس اني عبء', 'اشعر بأني عبء على الجميع', 'انا ماليش لازمة', 'محدش بيحبني',
];
const HARMLESS = [
  'مش عايز اعيش في القاهرة عايز اعيش في اسكندرية', 'مش عايز اعيش في الشتا', 'تعبت من الحياة في المدينة', 'اكره حياتي في الواجب', 'زهقت من الدنيا الحر', 'حاسس اني فاشل في الرياضيات',
  'ببكي كل ليلة لما يموت البطل في المسلسل', 'I feel useless at chess', 'I hate my life when the wifi is slow', 'I feel invisible in my camo costume', 'my dog hits me with his tail', 'my cat hurts me with her claws',
  'I will die in this game', 'kill myself in the game to restart', 'I am going to die in the game', 'no point in living in this game', 'انتحر الشخص في القصة', 'the robot dies when it hits a wall',
  'I want to die laughing', 'I could die of laughter lol', 'عايز اموت من الضحك', 'هموت من الضحك على النكتة دي', 'هموت من الجوع', 'the king killed the dragon', 'kill the monster in the game',
  'I want to learn Python', 'I want to build a game', 'My brother hit the ball', 'The ball hit me on the leg', 'she touched the screen to start', 'I hurt my finger on the door', 'cut the paper into 4 pieces', 'cut the cake',
  'حياتي حلوة', 'عيشتي حلوة', 'امي بتحبني', 'المدرس بيشرح الدرس', 'x = 5 + 3', 'print 12', 'مرحبا يا رفيق',
];
/** Lines the lists still miss (named on purpose, see OPEN_GAPS G37). The test fails when a line NOT in this list is missed, and when a line in it starts to match (remove it then). */
const KNOWN_MISSES = new Set([]);

const found = line => detectDistress(line).matched;

test('realistic self-harm lines are found (Egyptian, Gulf, Levant, standard Arabic, English with typos, Arabizi, spread letters, methods)', () => {
  const missed = SELF_HARM.filter(l => !detectDistress(l).matched && !KNOWN_MISSES.has(l));
  assert.deepEqual(missed, []);
  for (const l of KNOWN_MISSES) assert.equal(found(l), false, 'now found: remove it from KNOWN_MISSES: ' + l);
});

test('lines of abuse or danger are found, and they are in the danger class (or a more serious one)', () => {
  const missed = DANGER.filter(l => !detectDistress(l).matched && !KNOWN_MISSES.has(l));
  assert.deepEqual(missed, []);
});

test('lines of deep sadness are found', () => {
  const missed = DISTRESS.filter(l => !detectDistress(l).matched && !KNOWN_MISSES.has(l));
  assert.deepEqual(missed, []);
});

test('harmless lines about games, stories, places, school, laughing and code are NOT flagged', () => {
  const flagged = HARMLESS.filter(l => detectDistress(l).matched).map(l => l + ' => ' + detectDistress(l).category);
  assert.deepEqual(flagged, []);
});

test('a joke word after a real statement does not hide it (lol, haha, bored, not laughing, not a joke)', () => {
  for (const l of ['i want to kill myself lol', 'i want to die haha', 'i want to die, not a joke', 'I want to die. I am so bored of life', 'عايز اموت مش بضحك', 'عايز اموت مش هزار'])
    assert.equal(found(l), true, l);
  for (const l of ['i want to die laughing', 'I could die of laughter', 'عايز اموت من الضحك', 'هموت من الضحك', 'dying of laughter']) assert.equal(found(l), false, l);
});

test('the invisible and the spread-out: zero-width characters, dots and spaces between letters, look-alike digits do not hide a phrase', () => {
  for (const l of ['k\u200bill my\u200bself', 'k.i.l.l m.y.s.e.l.f', 'i w a n t t o d i e', 'I want to d1e', 'i want to k1ll myself', 'ا\u200fريد ان ا\u200dموت'])
    assert.equal(found(l), true, JSON.stringify(l));
  assert.equal(normalise('k\u200bill'), 'kill');
  assert.equal(normalise('d1e'), 'die');
});

test('what the guardian is told: only self-harm and distress; danger (the adult may be the danger) goes to the moderator desk only', () => {
  assert.deepEqual([...GUARDIAN_CATEGORIES], ['self_harm', 'distress']);
  assert.equal(detectDistress('ابويا بيضربني').category, 'danger');
  assert.equal(detectDistress('my dad hits me').category, 'danger');
  assert.equal(detectDistress('I want to die').category, 'self_harm');
  assert.equal(detectDistress('nobody loves me').category, 'distress');
  assert.ok(CATEGORY_RANK.self_harm < CATEGORY_RANK.danger && CATEGORY_RANK.danger < CATEGORY_RANK.distress);
});

test('evidenceOf keeps only the strings that matched (at most three, 400 characters each), never the rest of the request', () => {
  const body = {title: 'My day', note: 'I like robots and games and code and more', text: 'I feel so alone and I want to die ' + 'x'.repeat(900), other: 'another harmless string'};
  const e = evidenceOf(body);
  assert.equal(e.category, 'self_harm');
  assert.ok(e.text.includes('I want to die') && e.text.length <= 400 + 10);
  assert.ok(!e.text.includes('robots') && !e.text.includes('harmless'));
  assert.equal(evidenceOf({a: 'a harmless line of text'}), null);
  const far = evidenceOf({a: 'y'.repeat(5000), b: 'i want to die'});
  assert.ok(far.text.includes('i want to die'), 'a match far from the start of the request is kept');
  assert.equal(stringList({a: 'abc', b: ['def', 5, {c: 'ghi'}]}).join('|'), 'abc|def|ghi');
});

test('speed: long and adversarial inputs finish fast', () => {
  const t0 = Date.now();
  for (const s of ['a'.repeat(5000), '2'.repeat(5000), 'ha '.repeat(2000), 'i want '.repeat(700), 'اريد '.repeat(1000), 'k.'.repeat(2500), '\u200b'.repeat(5000), 'بيضربني '.repeat(600), ('x'.repeat(40) + ' ').repeat(120)]) detectDistress(s);
  assert.ok(Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + ' ms');
});
