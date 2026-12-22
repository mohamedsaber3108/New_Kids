# VP-10 bank brief (for the author of one domain and one level)

You write ONE file: `content-drafts/vp10/<domain>.L<NN>.bank.json`. It holds the authored text, in Arabic and English, of one level of one world. A program then builds the 16 missions of the level from it and checks everything. You read ONE input file: `content-drafts/vp10/input/<domain>.L<NN>.input.json` (band, ages, word limits, the 3 knowledge cards, the 16 briefs). Do not read other folders. Do not run code. Do not print or copy any secret.

## Who reads it
A child of the band in the input file (ages 7 to 15), in Arabic first, English second. Both languages say the SAME thing (same numbers, same meaning, similar length). Be warm, concrete, short. Use the child's world (the `context` of the briefs, Egyptian places, food, football, school, family). Never shame a child, never say "wrong!", never compare with other children, never use time pressure.

## Truth rules
- Everything must agree with the knowledge cards (key idea, worked example, concrete representation, misconceptions and their fixes, accuracy notes). Never contradict an accuracy note. Do not add facts the cards do not support.
- A FALSE statement must be a real misconception or an almost-right sentence a child might believe (use the card's misconceptions), never a silly one. A TRUE statement must be plainly true under the card.
- A scenario has exactly one right option; the two others are tempting but wrong (a misconception from the card). The three options are about equally long. Put the right option in different places (not always first).
- Hints never give the answer away. Hint 1 points at what to look at, hint 2 narrows it, hint 3 is the strongest nudge but still not the answer.
- Safety: nothing about self-harm, violence, fear, politics, religion disputes, money pressure, personal data. Feelings topics stay non-clinical (see the accuracy notes).

## Language rules (checked by a program; the file is refused if broken)
- Western digits 0-9 only, in both languages. The same numbers in the Arabic and the English text.
- No Latin letters inside Arabic text. No Arabic letters inside English text.
- Arabic registers (the input file's `registers`): `say` and `prompt` and `feedback` are ar-EG (Egyptian, for bands A and B) or simplified MSA (bands C and D); `options` and `hints` are SIMPLE MSA (no Egyptian words like مش, دلوقتي, إيه, كده, عشان, ازاي in options and hints). Titles are MSA. Arabic without tashkeel (no vowel marks).
- Word limits (the input file's `limits`): a `say` has at most `max_say_words` words, a `prompt`/`stem` at most `max_prompt_words`, a sentence at most `max_words_per_sentence` words (statements and explanations may run 1.6 times that, options 1.25 times).
- Banned phrases: غلط! فاشل إنت ذكي هتخسر بسرعة وإلا آخر فرصة; "wrong!", "you are so smart", "hurry", "last chance", "you will lose". Praise effort, never intelligence.

## Common mistakes of the first bank (avoid them)
- A prompt of 13 words when the limit is 12: count the words of every English `stem` and `say` before you write it, and cut.
- A number in one language only ("one breath" in Arabic with the word, "1 breath" in English with a digit): write numbers the same way in both (digits in both, or words in both).
- An Arabic text much shorter than its English text (a ratio under 0.6): make the Arabic a full natural sentence.
- The Egyptian words مش, دلوقتي, إيه, كده, عشان, ازاي inside `options`, `wrong_why` or `hints`: those fields are simple MSA (ليس, الآن, ماذا, هكذا, لأن, كيف).

## The shape of the file (exact; every text is `{"ar": "...", "en": "..."}`)
```
{
  "domain": "<domain>", "level": <n>,
  "skills": {
    "<domain>.L<NN>.s1": {
      "intro":  {ar,en},                         // a companion line before the lesson (<= max_say_words)
      "worked": {ar,en},                         // the worked example in one short say (<= max_say_words), from the card
      "statements": [                            // exactly 12: t1..t6 TRUE and f1..f6 FALSE
        {"id":"t1","text":{ar,en},"why":{ar,en},"wrong_why":{ar,en}}, ...
      ],                                         // why = the true reason the statement is true/false; wrong_why = a tempting but wrong reason
      "scenarios": [                             // exactly 6
        {"id":"c1","stem":{ar,en},"options":[{"id":"a","text":{ar,en}},{"id":"b","text":{ar,en}},{"id":"c","text":{ar,en}}],"answer":"b","explain":{ar,en}}, ...
      ],
      "sequences": [                             // exactly 2; 3 or 4 items listed IN THE RIGHT ORDER
        {"id":"q1","stem":{ar,en},"items":[{"id":"i1","text":{ar,en}},{"id":"i2","text":{ar,en}},{"id":"i3","text":{ar,en}}]}, ...
      ],
      "hints":   [{ar,en},{ar,en},{ar,en}],      // exactly 3
      "reflect": [{ar,en},{ar,en}]               // exactly 2 short prompts ("what did you learn", "what will you try")
    },
    "<domain>.L<NN>.s2": {...}, "<domain>.L<NN>.s3": {...}
  },
  "project": {"title":{ar,en},"stem":{ar,en},"steps":[{"id":"p1","text":{ar,en}},{"id":"p2",...},{"id":"p3",...},{"id":"p4",...}],"hints":[{ar,en},{ar,en}]},
                                                 // a small project of this level in 4 steps, listed in the right order
  "situations": [                                // exactly 2 real-life decisions that use the level's skills
    {"id":"x1","title":{ar,en},"stem":{ar,en},"options":[3 options as above],"answer":"a","explain":{ar,en}}, {"id":"x2",...}
  ],
  "simulation": {"title":{ar,en},"stem":{ar,en},"targets":[{"id":"yes","text":{ar,en}},{"id":"no","text":{ar,en}}],
                 "items":[{"id":"m1","text":{ar,en}}, ... 6 items],
                 "bins":{"yes":["m1","m3"],"no":["m2","m4","m5","m6"]},   // every item in exactly one bin; both bins not empty
                 "hints":[{ar,en},{ar,en}]}      // "what changes the result: sort the 6 things"
}
```
The three skills use their own card. Spread the statements so that the 6 true ones cover the key idea, the worked example and the vocabulary, and the 6 false ones are the misconceptions of the card and near-misses.

## Output
Write the file with the file tool (valid JSON, UTF-8, no comments). Then reply with ONE line: `done <path>` and nothing else. If you cannot write a file, reply with the JSON in several messages of at most 3000 characters each, each starting with `=== PART n of N ===`.
