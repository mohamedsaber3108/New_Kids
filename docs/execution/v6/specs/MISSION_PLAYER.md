# Spec: a mission player for children (VP-22, steps 07 to 11)

Everything here is behind the flag `PLAYER_V3`. With the flag off the present player stays the same. The server decides if an answer is right, as today.

## One step on the screen
From top to bottom: close and progress dots, the guide of the world with one short line when there is one, the picture, the question with a speaker button, the answers, one main button. No site menu, no footer, no floating button.

| State | What the child sees |
|---|---|
| Before an answer | the main button is quiet and says what is missing |
| Right | the choice is marked with a shape and a colour, one short reason, "Next" |
| First wrong answer | "Not yet. Look at it again", and help is offered |
| Second wrong answer | the full reason, then a similar new item when there is one |
| Loading or no network | the answer stays on the screen, with "Try again" |

Colour is never the only sign. No red cross for ages 7 to 10. No sound effect by default.

## Touch
| Type | Finger or mouse | Keyboard |
|---|---|---|
| Sort | tap a card, tap a box; or drag | choose a card with Enter, move to a box with the arrows, Enter |
| Match | tap one side, tap the other; a line or the same number joins them | the same with Tab and Enter |
| Order | drag, or tap in order | the present arrow buttons |

Targets are 44 px or more. A card can always go back. The screen reader says what moved and where. With reduced motion nothing slides.

## `visual`
```json
{"type": "bars", "data": {"parts": 4, "filled": 3}, "alt": {"ar": "شريط من 4 أجزاء، 3 منها ملونة", "en": "A bar of 4 parts, 3 are coloured"}}
```
Types: `number_line`, `bars`, `groups`, `shape`, `flow`, `balance`, `clue_table`, `scene`. Each has its own schema in `shared/schemas/`. An unknown type or bad data stops the build. The mission schema allows no unknown field today, and the public mission sends only named fields, so both need the new one.

`scene` uses up to 5 objects from one set that we draw once: child, tree, house, box, book, cup, ball, robot, cat, bus. No text inside a picture.

## `explain`
```json
{"explain": {"ar": "...", "en": "..."}}
```
It is part of the private mission. The answer route adds `reason` to its reply only after an answer: the short form after a right one, the whole form after the second wrong one. For a true or false step use `why` of the statement. For a situation use `explain` of the scenario. Both exist in the banks.

## Read to me
The browser's `speechSynthesis`, with a device voice only. Read the visible text and nothing else. The parent can switch it on by default for a child. If a real recorded voice is added later through T070, it takes the same button.

## Tests
Finish one mission of each kind by touch, mouse and keyboard, in both languages. The public mission holds no answer and no explanation. A wrong `visual` stops the build. Without a voice there is no button. A lost connection never loses an answer.
