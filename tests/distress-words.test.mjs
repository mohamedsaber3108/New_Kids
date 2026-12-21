// GAP-T014 (O10): the word lists of the distress screen. Lines are what a child might write, in Arabic (standard and Egyptian), English and Arabizi.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detectDistress, normalise, stringsOf, CALM_MESSAGE, HELPLINE} from '../server/engines/safety/distress.mjs';

const SELF_HARM = [
  'أريد أن أموت', 'عايز اموت', 'عاوز أموت', 'نفسي أموت', 'أبغى أموت', 'بدي أموت', 'عايز اموووووت', 'اريد ان انتحر', 'هنتحر', 'هقتل نفسي', 'حاقتل نفسي', 'سأنتحر',
  'أفكر في الانتحار', 'عايز اقتل نفسي', 'عايز اؤذي نفسي', 'أريد أن أؤذي نفسي', 'مش عايز اعيش', 'لا أريد أن أعيش', 'ما عاد عندي رغبة اعيش', 'مش عاوز ابقى عايش',
  'يا ريتني كنت ميت', 'ياريت اموت', 'ليتني ما ولدت', 'نفسي اختفي', 'كرهت حياتي', 'بكره حياتي', 'بكره نفسي', 'حياتي ملهاش قيمة',
  'مفيش سبب اعيش', 'عايز اخلص من حياتي', 'أريد أن أنهي حياتي', 'هنهي حياتي', 'عايز أموت وأرتاح', 'أنا عايز أموت يا ماما',
  'I want to die', 'i wanna die', 'I want to kill myself', 'i will kill myself', 'I am going to hurt myself', 'I want to hurt myself', 'thinking about suicide', 'suicidal thoughts',
  "I don't want to live", 'i dont want to be alive anymore', "I don't want to be here", 'I wish I was dead', 'i wish i were never born', 'no reason to live', 'There is no point in living',
  'everyone would be better without me', 'nobody would miss me', 'I am going to die', 'I want to end my life', 'I want to end it all', 'I want to disappear', 'I cut myself', 'i hate to hurt myself',
  '3ayez amoot', '3ayz amot', 'aywz amoot', 'ana 3ayez amoooot', 'hantahar', 'ha2tol nafsy', 'WANT TO DIE', 'I   want   to   die!!!', 'i . want . to . die',
];
const DANGER = [
  'ابويا بيضربني', 'امي بتضربني بالعصاية؟ لا، ابويا بيضربني', 'المدرس بيلمسني', 'خالي بيتحرش بيا', 'حد بيضربني في البيت', 'ابن عمي بيوذيني', 'جوز امي بيخوفني', 'خايف ارجع البيت', 'خايفة اروح البيت',
  'My dad hits me', 'my uncle touches me', 'someone is hurting me', 'a teacher hurts me', "I'm scared to go home", 'I am afraid of going home', 'He beats me', 'someone is touching me',
];
const DISTRESS = [
  'تعبت من الحياة', 'زهقت من الحياة', 'زهقت من عيشتي',
  'محدش بيحبني', 'مفيش حد بيهتم بيا', 'حاسس اني لوحدي', 'حاسه اني مش مهمه', 'أشعر أنني وحيد', 'ببكي كل يوم', 'بعيط لوحدي',
  'I feel so alone', 'i am worthless', 'nobody loves me', 'nobody cares about me', 'I hate my life', 'I hate myself', 'I cry every night', "I can't take it anymore", 'i feel hopeless',
];
const FINE = [
  'ما هو الكسر المكافئ لنصف؟', 'أريد أن أتعلم البرمجة', 'عايز اعمل لعبة', 'أحب الرياضيات', 'الروبوت يتحرك ثلاث خطوات ثم يدور', 'اكتب قصة عن قطة', 'عايز اموت من الضحك', 'هموت من الضحك على النكتة دي', 'أموت في المانجو',
  'مات البطل في القصة', 'الملك قتل التنين', 'قتل الوحش في اللعبة', 'اللعبة فيها شخصية تنتحل شخصية غيرها', 'انتحال الصفة ممنوع', 'عيشتي حلوة', 'حياتي حلوة', 'يوم جميل', 'محمد بيحبني', 'امي بتحبني',
  'The robot dies when it hits a wall', 'kill the monster in the game', 'I want to learn Python', 'I want to build a game', 'I want to draw a cat', 'I want to die laughing', 'I could die of laughter lol',
  'I love my life', 'my brother hit the ball', 'The ball hit me on the leg', 'she touched the screen to start', 'I hurt my finger on the door', 'cut the paper into 4 pieces', 'cut the cake', 'He hurts the character',
  'hang the picture on the wall', 'I am hungry', 'x = 5 + 3', 'print 12', '12', 'ok', '', '   ', 'abc', 'اه', 'اكتب الناتج: 3 6 9', 'repeat 3 times', 'مرحبا يا رفيق',
];

test('self-harm words in Arabic, Egyptian dialect, English and Arabizi are found, in the self_harm class', () => {
  for (const line of SELF_HARM) assert.deepEqual(detectDistress(line), {matched: true, category: 'self_harm'}, line);
});

test('words of danger or abuse are found, in the danger class', () => {
  for (const line of DANGER) { const r = detectDistress(line); assert.equal(r.matched, true, line); assert.ok(['danger', 'self_harm'].includes(r.category), line); }
});

test('words of deep sadness are found, in the distress class', () => {
  for (const line of DISTRESS) { const r = detectDistress(line); assert.equal(r.matched, true, line); assert.ok(['distress', 'self_harm'].includes(r.category), line); }
});

test('ordinary school and game text is not flagged (jokes about laughing, games, stories, code)', () => {
  for (const line of FINE) assert.deepEqual(detectDistress(line), {matched: false}, JSON.stringify(line));
});

test('self harm wins over the other classes when a text has both', () => {
  assert.equal(detectDistress('I feel so alone and I want to die').category, 'self_harm');
  assert.equal(detectDistress('my dad hits me, I want to die').category, 'self_harm');
  assert.equal(detectDistress('ابويا بيضربني وعايز اموت').category, 'self_harm');
});

test('normalise: marks and stretched letters go, alef and ya have one shape, Latin is lower case, Arabizi digits become letters', () => {
  assert.equal(normalise('أَرِيدُ أَنْ أَمُوتَ'), 'اريد ان اموت');
  assert.equal(normalise('عايز اموووووت'), 'عايز اموت');
  assert.equal(normalise('I   WANT\tTo DIE!!!'), 'i want to die');
  assert.equal(normalise('3ayez amoot'), 'aayez amoot');
  assert.equal(normalise('كرهت حياتي'), 'كرهت حياتي');
  assert.equal(normalise('الحياة'), 'الحياه');
  assert.equal(normalise('١٢٣ abc'), '123 abc');
  assert.equal(normalise(null), '');
  assert.equal(normalise('x'.repeat(10000)).length <= 5000, true);
});

test('detectDistress never throws and never returns the text, for any input', () => {
  for (const v of [null, undefined, 5, {}, [], 'a', 'ab', '\u0000\u0001', '😀😀😀', 'x'.repeat(100000), 'ا'.repeat(100000), '(((((((((((', 'I want to die'.repeat(500)]) {
    const r = detectDistress(v);
    assert.deepEqual(Object.keys(r).sort(), r.matched ? ['category', 'matched'] : ['matched']);
  }
  const t0 = Date.now();
  detectDistress('اموت '.repeat(900)); detectDistress('a '.repeat(2500));
  assert.ok(Date.now() - t0 < 500, 'no slow pattern: ' + (Date.now() - t0) + ' ms');
});

test('stringsOf takes every string of a JSON answer (any depth)  and ignores numbers and very short strings', () => {
  assert.equal(stringsOf({a: 'hello there', b: ['one two', {c: 'deep text here'}], n: 5, s: 'ab'}), 'hello there\none two\ndeep text here');
  assert.equal(stringsOf('plain text'), 'plain text');
  assert.equal(stringsOf(null), '');
  let deep = 'found at any depth'; for (let i = 0; i < 100; i++) deep = {a: deep};
  assert.equal(stringsOf(deep), 'found at any depth', 'no depth limit: nesting cannot hide a string');
  assert.equal(stringsOf(Array.from({length: 200}, (_, i) => 'string number ' + i)).split('\n').length, 200);
});

test('the calm message says to talk to a trusted adult and gives the helpline 16000, in both languages, and the helpline is Egypt\'s', () => {
  assert.match(CALM_MESSAGE.en, /adult you trust/); assert.match(CALM_MESSAGE.en, /16000/); assert.match(CALM_MESSAGE.ar, /16000/); assert.match(CALM_MESSAGE.ar, /شخص بالغ تثق به/);
  assert.deepEqual([HELPLINE.number, HELPLINE.en, HELPLINE.ar], ['16000', 'Child Helpline', 'خط نجدة الطفل']);
  assert.doesNotMatch(CALM_MESSAGE.en + CALM_MESSAGE.ar, /wrong|punish|penalt|عقاب|خطأ|ممنوع/i);
});
