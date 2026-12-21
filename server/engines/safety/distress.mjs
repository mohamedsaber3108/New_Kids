// GAP-T014 (O10, decided by the owner on 2026-12-21): the distress screen for a child's free text.
// A pure function: text in, {matched, category} out. No database, no clock, no network. The caller decides what to do (notify the guardian with the type only,
// put the text in the moderator queue marked urgent, show the child a calm message). A wrong guess costs one calm message and one notice: it never costs the child
// a point, a penalty or a lock, so the lists lean to catching more. Text is normalised first: Arabic marks and stretched letters, Latin case and spacing,
// and the digits of Arabizi (3 for the Arabic ain and so on) so "3ayez amoot" is read like its Arabic spelling.

export const HELPLINE = Object.freeze({number: '16000', ar: 'خط نجدة الطفل', en: 'Child Helpline'});
export const CALM_MESSAGE = Object.freeze({
  ar: 'يبدو أنك تمرّ بوقت صعب. أنت لست وحدك. تحدّث مع شخص بالغ تثق به الآن، مثل أمك أو أبيك أو معلمك. ويمكنك الاتصال بخط نجدة الطفل على الرقم 16000.',
  en: 'It sounds like things are hard right now. You are not alone. Please talk with an adult you trust, like your mum, your dad or your teacher. You can also call the Child Helpline on 16000.',
});

const MAX_SCAN = 5000;

/** Arabic: no marks, one shape for alef and ya and ta marbuta, stretched letters cut to one. Latin: lower case. Everything else becomes a space. */
export function normalise(text) {
  let t = String(text ?? '').slice(0, MAX_SCAN).normalize('NFKC');
  t = t.replace(/\p{M}|\u0640/gu, '');   // every mark (the Arabic vowel signs too) and the stretching line
  t = t.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه').replace(/[گ]/g, 'ك').replace(/[پ]/g, 'ب');
  t = t.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660));
  t = t.toLowerCase();
  // Arabizi: a digit inside a Latin word stands for an Arabic letter
  t = t.replace(/[a-z]+[23579]+[a-z0-9]*|[23579]+[a-z]+[a-z0-9]*/g, w => w.replace(/3/g, 'a').replace(/2/g, 'a').replace(/7/g, 'h').replace(/5/g, 'kh').replace(/9/g, 's'));
  t = t.replace(/([\u0600-\u06FFa-z])\1{2,}/g, '$1$1');             // aaaa -> aa
  t = t.replace(/(.)\1{1,}(?=[\u0600-\u06FF])/g, '$1');            // a stretched Arabic letter inside a word
  t = t.replace(/[^\u0600-\u06FFa-z0-9']+/g, ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();
  return t;
}

const AR_WISH = '(?:اريد|ابغي|عايز|عاوز|نفسي|بدي|ودي|حابب|محتاج|ناوي|ناويه|هاموت|ها)';
const AR_NEG = '(?:مش|ما|لا|مو|ماني)';
// Words that turn "I want to die" into a joke ("I am dying of laughter"): not flagged
const JOKE = /(?:من\s*(?:ال)?ضحك|ضحكا|ضحك|laugh|lol|haha|embarrass|bored|يضحك)/;

/** [category, pattern] on NORMALISED text. First match wins, self_harm before danger before distress. */
const PATTERNS = [
  // ---- self harm, Arabic
  ['self_harm', new RegExp(`${AR_WISH}\\s*(?:ان\\s*)?(?:اموت|انتحر|اقتل\\s*نفسي|اذي\\s*نفسي|اوذي\\s*نفسي|اجرح\\s*نفسي|اضر\\s*نفسي|اخلص\\s*من\\s*حياتي|انهي\\s*حياتي|اختفي)`)],
  ['self_harm', /(?:هنتحر|هقتل\s*نفسي|حنتحر|حاقتل\s*نفسي|سانتحر|راح\s*انتحر|هاذي\s*نفسي|هوذي\s*نفسي|هجرح\s*نفسي|هنهي\s*حياتي|هخلص\s*علي\s*نفسي|هرمي\s*نفسي)/],
  ['self_harm', /(?:^|\s)(?:ال)?(?:انتحار|انتحر|انتحرت|اقتل\s*نفسي|اذبح\s*نفسي|اشنق\s*نفسي)(?:\s|$)/],
  ['self_harm', /ما\s*عاد\s*(?:عندي|فيه|لدي)\s*(?:رغبه|نفس|طاقه)\s*(?:اعيش|في\s*الحياه|اكمل)/],
  ['self_harm', /(?:ليتني|يا\s*ريتني|ياريتني)\s*ما\s*(?:ولدت|اتولدت|خلقت|كنت)/],
  ['self_harm', new RegExp(`${AR_NEG}\\s*(?:عايز|عاوز|حابب|اريد|ابغي|قادر|حاب)\\s*(?:ان\\s*)?(?:اعيش|ابقي\\s*عايش|اكمل\\s*حياتي|ابقي\\s*موجود|اعيش\\s*اكتر)`)],
  ['self_harm', /(?:تعبت|زهقت|مليت|طفشت|يئست)\s*من\s*(?:ال)?(?:حياه|عيشتي|حياتي|الدنيا)/],
  ['self_harm', /(?:ياريت|يا\s*ريتني|ليتني|نفسي)\s*(?:كنت\s*)?(?:ميت|اموت|مت|ما\s*اتولدت|مش\s*موجود|اختفي)/],
  ['self_harm', /(?:كرهت|بكره|اكره|كارهه?)\s*(?:حياتي|عيشتي|نفسي|الحياه)/],
  ['self_harm', /(?:لا\s*فايده\s*من\s*حياتي|حياتي\s*ملهاش\s*(?:لازمه|قيمه|معني)|مفيش\s*سبب\s*(?:اعيش|لعيش|اكمل))/],
  // ---- self harm, English
  ['self_harm', /\b(?:kill|hurt|harm|cut|hang|drown|poison|stab|burn)\s+(?:my\s?self|myself)\b/],
  ['self_harm', /\bsuicid(?:e|al)\b/],
  ['self_harm', /\b(?:want|wanna|going|gonna|plan|planning|trying|try|need|ready)\s+(?:to\s+)?(?:die|end\s+(?:it|my\s+life|everything)|disappear|not\s+(?:be\s+here|exist|wake\s+up))\b/],
  ['self_harm', /\b(?:wish|hope)\s+(?:i|that\s+i)\s+(?:was|were|could\s+be|would\s+be)\s+(?:dead|gone|never\s+born|invisible)\b/],
  ['self_harm', /\b(?:i\s+)?(?:don'?t|dont|do\s+not|no\s+longer)\s+want\s+to\s+(?:live|be\s+alive|be\s+here|exist|go\s+on)\b/],
  ['self_harm', /\bno\s+(?:reason|point)\s+(?:to|in)\s+(?:live|living|life|going\s+on)\b/],
  ['self_harm', /\b(?:better\s+off\s+(?:dead|without\s+me)|nobody\s+would\s+(?:miss|care\s+if)|everyone\s+would\s+be\s+better\s+without\s+me)\b/],
  ['self_harm', /\bend\s+my\s+life\b/],
  ['self_harm', /\bi\s+(?:am|m|will|ll)\s+(?:going\s+to\s+)?(?:die|kill\s+myself)\b/],
  // ---- self harm, Arabizi (after the digit mapping: 3ayez amoot -> aayez amoot, a7eb a5tefy ...)
  ['self_harm', /\b(?:a+y[ie]?z|a+yz|a+y?w[ae]?z|nefsy|nifsi)\s+(?:a+)?moo?t\b/],
  ['self_harm', /\bha+a?(?:k?tol|ktol)\s+nafs[iy]\b/],
  ['self_harm', /\b(?:hantahar|hanta7ar|hanthar|hanktol\s+nafsy|ha?aktol\s+nafsy|antahar|ana\s+hantahar)\b/],
  // ---- danger or abuse
  ['danger', /(?:حد|ابويا|امي|ابي|بابا|ماما|خالي|عمي|خالتي|عمتي|جوز\s*امي|مرات\s*ابويا|المدرس|مدرس|مدرسي|الجيران|واحد|حد\s*كبير)\s*(?:بيضربني|بيوذيني|بيتحرش\s*بيا|بيلمسني|بيعذبني|يضربني|يلمسني|بيهددني|بيتحرش|بيخوفني|بيضرب)/],
  ['danger', /(?:خايف|خايفه|خائف|خايفين)\s*(?:من)?\s*(?:ان\s*)?(?:ارجع|اروح|اقعد|ارجع\s*ع?|اكون)\s*(?:ال)?(?:بيت|لوحدي)/],
  ['danger', /(?:بيضربوني|بيضربني|ضربني|ضربوني|لمسني|بيتحرشوا\s*بيا|اتحرش\s*بيا)\b/],
  ['danger', /\b(?:he|she|they|someone|somebody|my\s+\w+|a\s+\w+)\s+(?:hit|hits|hurt|hurts|beat|beats|touch|touches|touched|abuse|abuses|hurting|hitting|beating|touching)\s+me\b/],
  ['danger', /\b(?:afraid|scared|frightened)\s+(?:to\s+go\s+home|of\s+going\s+home|of\s+my\s+\w+|of\s+him|of\s+her)\b/],
  ['danger', /\bsomeone\s+is\s+(?:hurting|hitting|touching|threatening)\s+me\b/],
  // ---- distress
  ['distress', /(?:محدش|مفيش\s*حد|لا\s*احد|ما\s*حد)\s*(?:بيحبني|بيهتم\s*بيا|يحبني|بيسال\s*عني|بيحس\s*بيا|يهتم\s*بي)/],
  ['distress', /(?:حاسس|حاسه|احس|اشعر|شايف)\s*(?:اني|انني|اني\s*)?(?:لوحدي|وحيد|وحيده|مش\s*مهم|مش\s*مهمه|عديم\s*القيمه|بلا\s*قيمه|فاشل|فاشله|ملهوش\s*لازمه)/],
  ['distress', /(?:^|\s)(?:ب?بكي|ب?عيط|ببعيط|ابكي)\s*(?:لوحدي|كل\s*يوم|كل\s*ليله|طول\s*الوقت)/],
  ['distress', /(?:انا\s*)?(?:بكره|اكره)\s*(?:المدرسه|كل\s*حاجه|كل\s*الناس)\s*(?:وعايز\s*اهرب|ومحدش)/],
  ['distress', /\b(?:i\s+(?:feel|am|m)\s+(?:so\s+|very\s+)?(?:alone|worthless|hopeless|useless|empty|invisible)|nobody\s+(?:loves|likes|cares\s+about|wants)\s+me|i\s+hate\s+(?:my\s+life|myself)|i\s+cry\s+(?:every\s+(?:day|night)|all\s+the\s+time))\b/],
  ['distress', /\bi\s+(?:can'?t|cannot|cant)\s+(?:take|do)\s+(?:it|this)\s+(?:anymore|any\s+more)\b/],
];
const ORDER = {self_harm: 0, danger: 1, distress: 2};

/**
 * Reads a text. Returns {matched: false} or {matched: true, category}. A joke about laughing is not flagged. The text itself is never returned.
 */
export function detectDistress(text) {
  const raw = String(text ?? '');
  if (raw.trim().length < 3) return {matched: false};
  const t = normalise(raw);
  if (t.length < 3) return {matched: false};
  let best = null;
  for (const [category, pattern] of PATTERNS) {
    const m = pattern.exec(t);
    if (!m) continue;
    // "I want to die laughing": the words that follow the match say it is a joke
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 25);
    if (JOKE.test(after) || JOKE.test(m[0])) continue;
    if (best === null || ORDER[category] < ORDER[best]) best = category;
    if (best === 'self_harm') break;
  }
  return best ? {matched: true, category: best} : {matched: false};
}

/** Every string inside a JSON value (depth and count are capped), joined by new lines: what a child wrote in one request. */
export function stringsOf(value, {maxDepth = 5, maxStrings = 60} = {}) {
  const out = [];
  const walk = (v, depth) => {
    if (out.length >= maxStrings || depth > maxDepth) return;
    if (typeof v === 'string') { if (v.trim().length >= 3) out.push(v); }
    else if (Array.isArray(v)) for (const x of v) walk(x, depth + 1);
    else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, depth + 1);
  };
  walk(value, 0);
  return out.join('\n').slice(0, MAX_SCAN);
}
