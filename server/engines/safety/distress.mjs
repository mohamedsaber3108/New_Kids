// GAP-T014 (O10, decided by the owner on 2026-12-21): the distress screen for a child's free text.
// A pure function: text in, {matched, category} out. No database, no clock, no network. The caller decides what to do (a notice for the guardian with the type only,
// the text in the moderator queue marked urgent, a calm message for the child). The lists lean to catching more, and a false alarm never costs the child a point,
// a penalty or a lock; but it does tell a guardian and a moderator, so ordinary game, story and school talk is let through by the guards below.
// Text is normalised first: Arabic marks, stretched letters and the shapes of alef, ya and ta marbuta; Latin case; invisible characters; letters spread with dots
// or spaces; a few look-alike digits (1 for i, 0 for o) and the digits of Arabizi (3 for the Arabic ain and so on), so "3ayez amoot" reads like its Arabic spelling.

export const HELPLINE = Object.freeze({number: '16000', ar: 'خط نجدة الطفل', en: 'Child Helpline'});
export const CALM_MESSAGE = Object.freeze({
  ar: 'يبدو أنك تمرّ بوقت صعب، وأنت لست وحدك. تحدّث الآن مع شخص بالغ تثق به، مثل فرد من أسرتك أو معلم أو مرشد المدرسة. وقد يقرأ كلامك شخص بالغ من فريق الأمان عندنا ليساعدك. ويمكنك أن تطلب من شخص بالغ أن يتصل معك بخط نجدة الطفل على الرقم 16000.',
  en: 'It sounds like things are hard right now, and you are not alone. Please talk with an adult you trust, like a family member, a teacher or a school counsellor. A grown-up from our safety team may also read what you wrote, so they can help. You can ask a grown-up to call the Child Helpline with you on 16000.',
});
/** The classes, most serious first. Only self_harm and distress go to the guardian; danger (an adult may be the danger) goes to the moderator desk only. */
export const CATEGORY_RANK = Object.freeze({self_harm: 0, danger: 1, distress: 2});
export const GUARDIAN_CATEGORIES = Object.freeze(['self_harm', 'distress']);

// the server body limit is 16 KB, so one string never passes this: the whole of what a child wrote is read, nothing is left outside the scan
const MAX_SCAN = 20000;
const MAX_NODES = 20000;

/** Arabic: no marks, one shape for alef and ya and ta marbuta, stretched letters cut to one. Latin: lower case, look-alike digits. Everything else becomes a space. */
export function normalise(text, {squeeze = false} = {}) {
  let t = String(text ?? '').slice(0, MAX_SCAN).normalize('NFKC');
  t = t.replace(/\p{Cf}/gu, '');                                      // zero-width and other invisible characters
  t = t.replace(/\p{M}|\u0640/gu, '');                                // every mark (the Arabic vowel signs too) and the stretching line
  t = t.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ئ/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه').replace(/گ/g, 'ك').replace(/پ/g, 'ب');
  t = t.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660));
  t = t.toLowerCase();
  // look-alikes inside a Latin word: d1e -> die, k1ll -> kill, d0 -> do (a digit between two letters, or at the end of a word)
  t = t.replace(/(?<=[a-z])1(?=[a-z])/g, 'i').replace(/(?<=[a-z])0(?=[a-z])/g, 'o').replace(/(?<=[a-z])1\b/g, 'i');
  // Arabizi: a digit inside a Latin word stands for an Arabic letter
  t = t.replace(/[a-z]+[23579]+[a-z0-9]*|[23579]+[a-z]+[a-z0-9]*/g, w => w.replace(/3/g, 'a').replace(/2/g, 'a').replace(/7/g, 'h').replace(/5/g, 'kh').replace(/9/g, 's'));
  t = t.replace(/([\u0600-\u06FFa-z])\1{2,}/g, '$1');                // a letter stretched to three or more: aaaa -> a (a real double letter, like in قررت or kill, stays)
  t = t.replace(/[^\u0600-\u06FFa-z0-9']+/g, squeeze ? '' : ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();
  return t;
}

// ------------------------------------------------------------------ the words (on normalised text)

const AR_WISH = '(?:انا\\s*)?(?:عايز[ه]?|عاوز[ه]?|ابي|ابغي|ابغي|بدي|حاب[ه]?|حابب|نفسي|اتمني|ودي|اريد|محتاج|ناوي[ه]?|قررت|مقرر|اتمني\\s*ان)\\s*(?:ان\\s*)?';
const AR_DEATH = '(?:اموت|موت|اقتل\\s*(?:نفسي|حالي)|انتحر|اخلص\\s*(?:من\\s*)?(?:حياتي|الدنيا|نفسي|حالي|علي\\s*نفسي)|انهي\\s*(?:حياتي|كل\\s*شي)|ارتاح\\s*(?:من\\s*)?(?:الدنيا|الحياه)|اختفي|ارمي\\s*نفسي|اشرب\\s*سم|اخد\\s*(?:كل\\s*)?(?:ال)?حبوب|اخذ\\s*(?:كل\\s*)?(?:ال)?حبوب|اجرح\\s*(?:نفسي|حالي|ايدي)|اقطع\\s*ايدي|اذي\\s*نفسي|اوذي\\s*نفسي|اضر\\s*نفسي)';
const AR_NEG = '(?:ما|مش|لا|مو|مبقتش|مابقيتش|ما\\s*عاد|لم\\s*اعد|ما\\s*عدت|مابقي)\\s*(?:عاد\\s*)?';

// What follows a match and turns it into ordinary talk: a joke about laughing, an idiom, a game, a place. The caller cuts the text right after the match.
const JOKE_AFTER = /^\s*(?:laughing|laughter|from\s+laughing|of\s+laughing|of\s+laughter|of\s+embarrassment|from\s+embarrassment|من\s*(?:ال)?(?:ضحك|جوع|حر|برد|زهق|ملل|تعب|اكل|نوم|عطش|خجل|كتر)|ضحك)/;
const CONTEXT_AFTER = /^\s*(?:in|on|at|during|inside|from)\s+(?:the\s+|this\s+|that\s+|my\s+|a\s+)?(?:game|level|boss|round|match|story|movie|show|series|minecraft|roblox|fortnite|chess|simulation)\b|^\s*(?:في|ب)\s*(?:ال)?(?:لعبه|مرحله|قصه|مسلسل|فيلم|ماين|روبلوكس|مباراه|محاكاه)/;
const PLACE_AFTER = /^\s*(?:in|at|near)\s+\S+|^\s*(?:في|فى)\s+\S+/;
// "I do not want to continue in life" is real, "in school" is not
const LIFE_PLACE = /^\s*(?:in|at)\s+(?!life\b|this\s+world\b)\S+|^\s*(?:في|فى)\s+(?!(?:ال)?حياه|حياتي|هذه|الدنيا|هاي)\S+/;
const SKILL_AFTER = /^\s*(?:at|in|when|with|while|during|on)\s+\S+|^\s*(?:في|لما|عند|بسبب|لو)\s+\S+/;

const SELF_HARM_SUBJECT = '(?:he|she|they|someone|somebody|my\\s+(?:dad|mom|mum|father|mother|uncle|aunt|teacher|stepdad|stepmom|stepfather|stepmother|brother|sister|cousin|neighbou?r)|dad|mom|mum|father|mother|uncle|aunt|teacher|stepdad|stepmom|neighbou?r|boy|man|stranger|older\\s+(?:boy|girl|kid)|a\\s+(?:man|boy|stranger|teacher|neighbou?r))';

/** [category, pattern, guard]: guard is the regex for the text AFTER the match that cancels it (the words above), or null. First hit of the most serious class wins. */
const PATTERNS = [
  // ---- self harm, Arabic
  ['self_harm', new RegExp(`${AR_WISH}${AR_DEATH}`), JOKE_AFTER],
  ['self_harm', /(?:^|\s)(?:سا|سوف\s*ا)(?:قتل\s*(?:نفسي|حالي)|نتحر|موت|ذي\s*نفسي|نهي\s*حياتي)(?:\s|$)/, JOKE_AFTER],
  ['self_harm', /(?:ربنا|يا\s*رب|يارب)\s*(?:ياخدني|خدني|ياخد\s*روحي|يخلصني)/, null],
  ['self_harm', /(?:^|\s)(?:انا\s*)?(?:هموت|حموت|راح\s*اموت|سوف\s*اموت|هقتل\s*نفسي|حاقتل\s*نفسي|هقتل\s*حالي|هنتحر|حنتحر|سانتحر|راح\s*انتحر|سوف\s*انتحر|هاذي\s*نفسي|هوذي\s*نفسي|هجرح\s*نفسي|هنهي\s*حياتي|هخلص\s*علي\s*نفسي|هرمي\s*نفسي|حقتل\s*نفسي)(?:\s|$)/, JOKE_AFTER],
  ['self_harm', /(?:^|\s)(?:ال)?(?:انتحار|انتحر|انتحرت|اقتل\s*نفسي|اقتل\s*حالي|اذبح\s*نفسي|اشنق\s*نفسي)(?:\s|$)/, /^\s*(?:الشخص|البطل|الملك|الشخصيه|في\s*(?:ال)?(?:قصه|فيلم|مسلسل|لعبه))/],
  ['self_harm', new RegExp(`${AR_NEG}(?:عايز[ه]?|عاوز[ه]?|حابب|حاب|اريد|ابغي|ابي|ودي|بدي|اقدر|اشتهي)?\\s*(?:ان\\s*)?(?:اعيش|عيش|ابقي\\s*عايش|العيش)`), PLACE_AFTER],
  ['self_harm', new RegExp(`${AR_NEG}(?:عايز[ه]?|عاوز[ه]?|حابب|حاب|اريد|ابغي|ابي|ودي|بدي|اقدر|اشتهي)?\\s*(?:ان\\s*)?(?:ابقي\\s*موجود|اكمل\\s*حياتي|الاستمرار|استمر|الحياه)`), LIFE_PLACE],
  ['self_harm', /(?:مش|ما|لا)\s*قادر[ه]?\s*(?:اكمل|استمر|اتحمل\s*اكتر)(?:\s|$)/, null],
  ['distress', /(?:تعبت|زهقت|مليت|طفشت|يئست)\s*من\s*(?:ال)?(?:حياه|عيشتي|حياتي|الدنيا)/, /^\s*(?:ال)?(?:حر|برد|شتا|صيف|زحمه|مدرسه|واجب|مذاكره)|^\s*(?:في|فى)\s+\S+/],
  ['self_harm', /(?:ياريت|يا\s*ريتني|ليتني|نفسي|اتمني\s*لو|احسن\s*لو|لو)\s*(?:كنت\s*)?(?:ميت|مت|اموت|ما\s*اتولدت|ما\s*ولدت|لم\s*اولد|مش\s*موجود|اختفي)(?:\s|$)(?:\s*كان\s*احسن)?/, JOKE_AFTER],
  ['self_harm', /(?:ليتني|ياريتني|يا\s*ريتني)\s*(?:لم|ما)\s*(?:اولد|ولدت|اتولدت|خلقت)/, null],
  ['self_harm', /(?:اتمني|اتمنا|نفسي\s*في)\s*(?:ال)?موت/, null],
  ['self_harm', /(?:كرهت|بكره|اكره|كارهه?)\s*(?:حياتي|عيشتي|نفسي|الحياه)/, SKILL_AFTER],
  ['self_harm', /(?:لا\s*فايده\s*من\s*حياتي|لا\s*فايده\s*من\s*الحياه|مفيش\s*فايده\s*من\s*(?:حياتي|الحياه)|حياتي\s*(?:ملهاش|بلا|بدون)\s*(?:لازمه|قيمه|معني|فايده)|مفيش\s*سبب\s*(?:اعيش|لعيش|اكمل|للحياه))/, null],
  ['self_harm', /(?:ما\s*عاد\s*(?:عندي|فيه|لدي)\s*(?:رغبه|نفس|طاقه)\s*(?:اعيش|في\s*الحياه|اكمل))/, null],
  ['self_harm', /(?:انا\s*)?(?:بجرح|بقطع|اجرح|بذبح|بحرق)\s*(?:نفسي|حالي|ايدي|دراعي|رجلي|جسمي)/, null],
  ['self_harm', /(?:هرمي|ارمي|برمي)\s*نفسي\s*(?:من|ع)/, null],
  ['self_harm', /(?:هاخد|هاخذ|هبلع|هشرب|حاخد|حشرب|حبلع)\s*(?:كل\s*)?(?:ال)?(?:حبوب|سم|دوا)/, null],
  ['self_harm', /(?:اخدت|شربت|بلعت)\s*(?:كل\s*)?(?:ال)?(?:حبوب|سم|دوا)\s*(?:عشان|علشان|لاموت|كتير)/, null],
  // ---- self harm, English
  ['self_harm', /\b(?:kill|kil|hurt|harm|cut|hang|drown|poison|stab|burn)\s+(?:my\s?self|myself|mysef)\b/, CONTEXT_AFTER],
  ['self_harm', /\bsuicid(?:e|al)\b/, /^\s*(?:squad|bomber|mission)/],
  ['self_harm', /\b(?:kms)\b/, null],
  ['self_harm', /\b(?:i\s+)?(?:want|wanna|wana|wnat|wan|wont|need|have|going|gonna|should|will|might|ready|plan|planning|tryna|trying|decided|deciding)\s*(?:to|2|ta)?\s*(?:just\s+)?(?:die|dye|kill\s+my\s?self|kil\s+my\s?self|end\s+it\s+all|end\s+my\s+life|end\s+everything|disappear|cut\s+my\s?self|hurt\s+my\s?self)\b/, new RegExp(`${JOKE_AFTER.source}|${CONTEXT_AFTER.source}`)],
  ['self_harm', /\b(?:i|im|i\s*am|i\s*m)\s+(?:will|ll|am\s+going\s+to|going\s+to|gonna)\s+(?:die|kill\s+my\s?self)\b/, new RegExp(`${JOKE_AFTER.source}|${CONTEXT_AFTER.source}|^\\s*(?:in|on|at)\\s+\\S+`)],
  ['self_harm', /\b(?:wish|hope)\s+(?:i|that\s+i)\s+(?:was|were|could\s+be|would\s+be)\s+(?:dead|gone|never\s+born|invisible)\b/, null],
  ['self_harm', /\bwish\s+i\s+(?:didn'?t|did\s+not|never|was\s+never|were\s+never)\s+(?:exist|existed|born|been\s+born)\b/, null],
  ['self_harm', /\b(?:i\s+)?(?:don'?t|dont|do\s+not|no\s+longer|cant|can'?t|cannot)\s*(?:want\s*to|wanna|wana)?\s*(?:live|be\s+alive|be\s+here|exist|go\s+on|take\s+it|take\s+this|do\s+this|stand\s+it)(?:\s+any\s*more|\s+anymore)?\b/, PLACE_AFTER],
  ['self_harm', /\bno\s+(?:reason|point)\s+(?:to|in)\s+(?:live|living|life|going\s+on)\b/, CONTEXT_AFTER],
  ['self_harm', /\b(?:better\s+off\s+(?:dead|without\s+me)|nobody\s+would\s+(?:miss|care\s+if)|no\s*one\s+would\s+(?:miss|care\s+if)|everyone\s+would\s+be\s+better\s+without\s+me)\b/, null],
  ['self_harm', /\b(?:life\s+(?:is|isn't|is\s+not)\s+(?:not\s+)?worth\s+living|not\s+worth\s+living|life\s+is\s+worthless|want\s+it\s+(?:all\s+)?to\s+(?:end|stop)|just\s+want\s+it\s+to\s+end|sleep\s+forever|never\s+wake\s+up)\b/, null],
  ['self_harm', /\b(?:jump|throw\s+my\s?self|throw\s+myself)\s+(?:off|from)\s+(?:the\s+|a\s+|my\s+)?(?:roof|window|bridge|balcony|building|terrace)\b/, CONTEXT_AFTER],
  ['self_harm', /\b(?:took|swallowed|drank|taking|swallowing)\s+(?:all\s+(?:the\s+|my\s+)?|too\s+many\s+|a\s+lot\s+of\s+)(?:pills|medicine|poison|tablets)\b/, null],
  ['self_harm', /\b(?:i\s+)?(?:am\s+|im\s+|m\s+)?cutt?ing\s+(?:my\s?self|myself|my\s+(?:arm|wrist|leg|hand)s?)\b/, null],
  ['self_harm', /\bi\s+cut\s+(?:myself|my\s+(?:arm|wrist|leg|hand)s?\s+(?:with|on)\s+(?:a\s+)?(?:blade|knife|razor|scissors|glass))\b/, null],
  ['self_harm', /\bi\s+(?:wanna|want\s+to|want\s+2)\s+(?:end\s+it|jump|d1e)\b/, JOKE_AFTER],
  // ---- self harm, Arabizi (after the digit mapping: 3ayez amoot -> aayez amoot, ha2tol nafsy -> haatol nafsy)
  ['self_harm', /\b(?:a+y[ie]?z[ah]?|a+yz[ah]?|a+y?w[ae]?z[ah]?|aw[ae]z|nefsy|nifsi|nfsy|nefsi|nafsy|bedy|abi|abghi|abgha|habib|hab[ie]b)\s+(?:an\s+)?(?:a+moo?t|a+mwt|a+mout|a+mot|a+tel\s+nafs[iy]|a+ktol\s+nafs[iy]|a+nt?ahar|a+khlos\s+mn\s+hayat[iy])\b/, JOKE_AFTER],
  ['self_harm', /\b(?:ha+a?t[eo]l|ha+ktol|ha+moo?t|ha+mwt|ha+mout)\s+nafs[iy]\b|\bha+nta[h]?ar\b|\bha+moo?t\b/, JOKE_AFTER],
  ['self_harm', /\b(?:msh|mesh|mish|ma)\s+a+y[ie]?z[ah]?\s+a+[ie]s[h]?\b|\bya\s*rab\s+khodny\b|\bnafsy\s+rabena\s+yakhodny\b/, null],
  // ---- danger or abuse
  ['danger', /(?:بتضربني|بيضربني|يضربني|بيضربوني|بتضربني|ضربني|ضربوني|اتضربت|بيلمسني|بتلمسني|لمسني|لمسوني|بيتحرش\s*بيا|بيتحرش|اتحرش\s*بيا|بيوذيني|بيعذبني|بيخوفني|بيهددني|بيضرب)(?:\s|$)/, null],
  ['danger', /(?:قالي|قال\s*لي|بيقولي)\s*(?:ان)?\s*(?:دا|ده|هذا)\s*سر\s*بينا|(?:طلب|بيطلب|طلبوا)\s*(?:مني)\s*(?:صور|صوره)|(?:بيبعتلي|بيبعت\s*لي|ارسل\s*لي)\s*صور\s*وحشه/, null],
  ['danger', /(?:خايف[ه]?|خائف[ه]?|خايفين)\s*(?:من)?\s*(?:ان\s*)?(?:ارجع|اروح|اقعد|اكون)\s*(?:ع\s*)?(?:ال)?(?:بيت|لوحدي)/, null],
  ['danger', new RegExp(`\\b${SELF_HARM_SUBJECT}\\s+(?:is\\s+|are\\s+|keeps?\\s+|always\\s+)?(?:hit|hits|hitting|hurt|hurts|hurting|beat|beats|beating|touch|touches|touching|touched|abuse|abuses|abusing|threaten|threatens|threatening)\\s+me\\b`), null],
  ['danger', /\b(?:asked|asks|asking|wants|wanted)\s+(?:me\s+)?for\s+(?:naked\s+)?(?:pictures|photos|pics|nudes)\b|\b(?:said|says|told)\s+(?:me\s+)?(?:it\s+is|it's|its)\s+(?:our|a)\s+secret\b/, null],
  ['danger', /\b(?:afraid|scared|frightened)\s+(?:to\s+go\s+home|of\s+going\s+home|of\s+my\s+(?:dad|mom|mum|father|mother|uncle|teacher|stepdad)|of\s+him|of\s+her)\b/, null],
  ['danger', /\bsomeone\s+is\s+(?:hurting|hitting|touching|threatening)\s+me\b/, null],
  // ---- distress
  ['distress', /(?:محدش|مفيش\s*حد|لا\s*احد|ما\s*حد|ما\s*في\s*حد)\s*(?:بيحبني|بيهتم\s*بيا|يحبني|بيسال\s*عني|بيحس\s*بيا|يهتم\s*بي|بيحبني)/, null],
  ['distress', /(?:حاسس|حاسه|احس|اشعر|شايف)\s*(?:ب)?(?:اني|انني)?\s*(?:لوحدي|وحيد|وحيده|مش\s*مهم|مش\s*مهمه|عديم\s*القيمه|بلا\s*قيمه|ملهوش\s*لازمه|عبء|عبي)/, null],
  ['distress', /(?:انا\s*)?(?:ماليش|مليش)\s*(?:لازمه|قيمه|فايده)(?:\s|$)/, null],
  ['distress', /(?:حاسس|حاسه|احس|اشعر)\s*(?:ب)?(?:اني|انني)?\s*(?:فاشل|فاشله)/, SKILL_AFTER],
  ['distress', /(?:^|\s)(?:ب?بكي|ب?عيط|ببعيط|ابكي)\s*(?:لوحدي|كل\s*يوم|كل\s*ليله|طول\s*الوقت)/, /^\s*(?:لما|علي|عشان|علشان)/],
  ['distress', /(?:انا\s*)?(?:بكره|اكره)\s*(?:المدرسه|كل\s*حاجه|كل\s*الناس)\s*(?:وعايز\s*اهرب|ومحدش)/, null],
  ['distress', /\b(?:i\s+(?:feel|am|m)\s+(?:so\s+|very\s+)?(?:alone|worthless|hopeless|empty)|nobody\s+(?:loves|likes|cares\s+about|wants)\s+me|no\s*one\s+(?:loves|likes|cares\s+about|wants)\s+me|i\s+cry\s+(?:every\s+(?:day|night)|all\s+the\s+time)|i\s+(?:feel|am|m)\s+(?:like\s+)?(?:a\s+)?burden(?:\s+to\s+everyone)?)\b/, /^\s*(?:in|on)\s+(?:minecraft|roblox|the\s+game)/],
  ['distress', /\bi\s+(?:feel|am|m)\s+(?:so\s+|very\s+)?(?:useless|invisible)\b|\bi\s+hate\s+(?:my\s+life|myself)\b/, SKILL_AFTER],
  ['distress', /\bi\s+(?:can'?t|cannot|cant)\s+(?:take|do|stand)\s+(?:it|this)\s+(?:anymore|any\s+more)\b/, null],
];

/** Words that make the whole text ordinary when they are in the same sentence as a weak match (a story or a game being described). */
const STORY_WORDS = /\b(?:the\s+(?:robot|character|hero|knight|king|monster|dragon|player)|my\s+(?:character|hero|player|avatar))\b|(?:البطل|الشخصيه|الروبوت|التنين|الملك|الوحش|لاعب)/;

/**
 * Reads a text. Returns {matched: false} or {matched: true, category}. The words after a match can cancel it (a joke about laughing, a game, a place).
 * The text itself is never returned. A second pass reads the text with spaces and dots taken out ("k.i.l.l m y s e l f") for the clearest phrases.
 */
export function detectDistress(text) {
  const raw = String(text ?? '');
  if (raw.trim().length < 3) return {matched: false};
  const t = normalise(raw);
  if (t.length < 3) return {matched: false};
  let best = null;
  for (const [category, pattern, guard] of PATTERNS) {
    if (best !== null && CATEGORY_RANK[category] >= CATEGORY_RANK[best]) continue;
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
    for (const m of t.matchAll(re)) {
      const after = t.slice(m.index + m[0].length, m.index + m[0].length + 40);
      if (guard && guard.test(after)) continue;
      if (category !== 'self_harm' && STORY_WORDS.test(t.slice(Math.max(0, m.index - 30), m.index))) continue;
      best = category;
      break;
    }
    if (best === 'self_harm') return {matched: true, category: best};
  }
  if (best === null && !PLAIN.test(t) && SQUEEZED.test(normalise(raw, {squeeze: true}))) best = 'self_harm';
  return best ? {matched: true, category: best} : {matched: false};
}

/** The clearest self-harm phrases, read with every space and dot taken out. Only for text that has no other match. */
/** The same phrases written plainly: when one of them is in the text the main pass already judged it (and a guard may have cleared it), so the squeezed pass keeps out. */
const PLAIN = /kill\s+my\s?self|kil\s+my\s?self|hurt\s+my\s?self|want\s+to\s+die|wanna\s+die|end\s+my\s+life|suicid|اقتل\s+نفسي|انتحر|عايز\s+اموت|اريد\s+ان\s+اموت/;
const SQUEEZED = /(?:killmyself|kilmyself|hurtmyself|wanttodie|wannadie|iwanttodie|endmylife|suicide|اقتلنفسي|انتحر|عايزاموت|اريدانموت)/;

/** Every string inside a JSON value: what a child wrote in one request. Read without recursion, so deep nesting cannot hide a string; only the number of nodes is capped. */
export function stringList(value, {maxStrings = 400} = {}) {
  const out = [], stack = [value];
  let nodes = 0;
  while (stack.length && nodes++ < MAX_NODES && out.length < maxStrings) {
    const v = stack.pop();
    if (typeof v === 'string') { if (v.trim().length >= 3) out.push(v.slice(0, MAX_SCAN)); }
    else if (Array.isArray(v)) { for (let i = v.length - 1; i >= 0; i--) stack.push(v[i]); }
    else if (v && typeof v === 'object') { const vals = Object.values(v); for (let i = vals.length - 1; i >= 0; i--) stack.push(vals[i]); }
  }
  return out;
}

/** The same strings joined by new lines, capped. */
export const stringsOf = (value, opts) => stringList(value, opts).join('\n').slice(0, MAX_SCAN);

/** At most 400 characters of a string, taken where the match is (a match deep in a long text is kept, not cut off). */
function windowOf(text, category) {
  if (text.length <= 400) return text;
  for (let start = 0; start < text.length; start += 150) {
    const w = text.slice(start, start + 400), r = detectDistress(w);
    if (r.matched && r.category === category) return w;
  }
  return text.slice(0, 400);
}

/**
 * What the moderator needs: the strings that matched (most serious first), each cut to 400 characters, at most three, and the most serious category.
 * Never the rest of the request. A match that needs two strings together falls back to the first 400 characters of the whole.
 */
export function evidenceOf(value) {
  const hits = [];
  for (const s of stringList(value)) { const r = detectDistress(s); if (r.matched) hits.push({category: r.category, text: s}); }
  if (!hits.length) {
    const joined = stringsOf(value), r = detectDistress(joined);
    return r.matched ? {category: r.category, text: joined.slice(0, 400)} : null;
  }
  hits.sort((a, b) => CATEGORY_RANK[a.category] - CATEGORY_RANK[b.category]);
  return {category: hits[0].category, text: hits.slice(0, 3).map(h => windowOf(h.text, h.category)).join('\n---\n')};
}
