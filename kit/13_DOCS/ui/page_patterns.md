# Page patterns: one brand across every page

> Binding for every UI task (see `ui_quality_gate.md` UQ-00). A new page **must** pick one template below and write its design contract from it. Mission activities keep using the shared FRAME + one of the 10 archetypes in `09_DATA/layout_archetypes.json` (§5 here only wraps them).
> Sources: `09_DATA/design_tokens.json`, `layout_archetypes.json`, `copy_lexicon.json`, `style_guide.json`, `characters/_band_matrix.json`, `v4_amendments.md` (C1–C6, F7). Where this file and those disagree, those win.
> F7: no layout, illustration or copy is taken from a third-party product. The patterns below are written from our tokens and our users' jobs.

## 0. Foundations shared by every page

### 0.1 Token → CSS variable names (generated, never hand-written)
`scripts/tokens/build.mjs` (task UI-02) turns `design_tokens.json` into `src/kit/tokens.css`:
| Token | CSS variable | Notes |
|---|---|---|
| color.bg / surface / ink / ink_muted / line / focus | `--usam-bg`, `--usam-surface`, `--usam-ink`, `--usam-ink-muted`, `--usam-line`, `--usam-focus` | |
| color.feedback.* | `--usam-fb-correct`, `--usam-fb-near-miss`, `--usam-fb-try-again`, `--usam-fb-info` | try_again is grey, never red |
| color.world.* | `--usam-world-ai`, `-code`, `-eng`, `-ent`, `-ct`, `-math`, `-life` | One accent per world; the page sets `--usam-accent: var(--usam-world-x)` |
| font.* | `--usam-font-ar`, `--usam-font-en`, `--usam-font-mono` | Body picks by `:lang(ar)` / `:lang(en)` |
| type_scale_rem[band] | `--usam-fs-body`, `--usam-fs-title`, `--usam-fs-button` set on `[data-band="A".."D"]` | Public, parent and admin pages = `data-band="D"` |
| line_height | `--usam-lh` (1.7 ar / 1.5 en) | |
| space_px | `--usam-s-0` … `--usam-s-8` (0,4,8,12,16,24,32,48,64) | |
| radius_px | `--usam-r-sm` 8, `--usam-r-md` 14, `--usam-r-lg` 22, `--usam-r-pill` | |
| touch_target_px[band] | `--usam-target` on `[data-band]` | 64/56/48/44 |
| motion | `--usam-d-instant` … `--usam-d-celebrate`, `--usam-ease`, `--usam-ease-bounce` | Reduced motion sets durations to 0 except essential motion |
| elevation | `--usam-e-0/1/2` | |

**Brand migration note:** the live site uses a dark-green/cream palette with Tajawal + DM Sans and about 353 raw hex values. The kit tokens (warm `#FFF9F0` background, ink `#1F2430`, 7 world accents, Baloo fonts) are the target. Task **UI-02** moves the site to tokens in one step. Until it lands, new code still uses only tokens.

### 0.2 Bands
| Band | Ages (by grade) | Body / title / button | Target | Max choices | Companion dock | Reading |
|---|---|---|---|---|---|---|
| A | 7–8 | 22 / 32 / 22 px | 64 | 3 | full body | voice-first; icons + 1-line captions; no paragraph text |
| B | 9–10 | 20 / 28 / 20 | 56 | 4 | side panel | short sentences ≤ 12 words |
| C | 11–12 | 18 / 24 / 18 | 48 | 5 | button | ≤ 18 words |
| D | 13–15, parents, admin | 16 / 22 / 16 | 44 | 6 | button | normal |

### 0.3 RTL rules for all templates
1. `html[lang=ar][dir=rtl]` is the default. The language toggle flips `lang`/`dir` live.
2. Use logical CSS only (`inline-start/end`, `block-start/end`). The reading start is the **right** edge in Arabic.
3. Mirror directional icons: back/forward arrows, chevrons, "next" and progress direction. Do **not** mirror logos, play/pause, clocks, checkmarks, maths, code, charts or the number line (these canvases are `dir="ltr"` inside the RTL frame).
4. Use Western digits 0–9 in both languages. Isolate mixed scripts with `<bdi>`.
5. Progress bars fill from inline-start (right in ar). Carousels scroll from inline-start.
6. The companion dock sits at **inline-start** (right in RTL, left in LTR) for child pages, per `layout_archetypes.frame.companion_dock.side`. On public pages the floating helper sits at **inline-end bottom** so it never covers the reading start (see §8).

### 0.4 Forbidden defaults (apply to every page)
- Numbered section eyebrows ("01 / …") with no sequence meaning.
- Four equal cards with an icon, a title and one grey line as the main content of a section.
- Decorative orbs, blobs, glass or gradients with no product meaning. A world backdrop is allowed because it *is* the product.
- Text under 14 px. Grey-on-cream body text below 4.5:1.
- An auto-scrolling marquee or ticker.
- Generic "Get started" / "Learn more" labels. Use the job: "ابدأ أول مهمة" / "Start the first mission".
- Arabic-Indic digits.
- Buttons used as links (use `<a href>`).
- Leaderboards, countdowns, streak-loss copy, random rewards (C5).

### 0.5 Global chrome
| Region | Public | Child app | Guardian | Admin / moderator |
|---|---|---|---|---|
| Header | Logo (`UsamLogo`, official file, resized derivative, never redrawn) at inline-start · primary nav as `<a>` (5 items max) · language toggle (shows the *other* language name: "English" / "العربية") · theme toggle (optional) · **one** primary CTA "ابدأ كولي أمر" + text link "دخول" | Exit/home · world name · progress dots · mute · settings (band-sized targets) | Logo · child switcher · nav (Overview, Children, Goals, Reports, Settings) · account menu | Logo · environment badge · global search · role badge · account |
| Nav on mobile | Disclosure menu (`<button aria-expanded>`) that opens a full-height sheet with 56 px rows; focus is trapped and Esc closes it | Bottom bar, 4 items max (Home/Map, Missions, My Island, Progress), with labels + icons | Bottom bar (Overview, Children, Reports, Settings) | Collapsible side rail (icons + labels), tables scroll horizontally |
| Footer | 3 link groups (Explore, Parents, Legal) as `<a>` ≥ 44 px rows on mobile, the USAM parent-site link, © year | none (stays in the frame) | slim legal links | none |
| Skip link | "تخطَّ إلى المحتوى" → `#main` | same | same | same |

## 1. Landing `/` (template P-LAND)
**User + job:** a parent (main reader, phone, Egypt) deciding whether this is safe and worth trying; a child (7–15) looking over their shoulder.
**First-read object:** what the child will *do*: one live mini-mission card in the hero that the visitor can tap.
**Primary action:** "ابدأ كولي أمر" (start as guardian) → `/signup`. Secondary: "جرّب مهمة الآن" (try a mission now, no account) → inline demo.
| Region (top → bottom) | Content | Components | Tokens / notes |
|---|---|---|---|
| Hero | H1 (one line of value, MSA), 1 sentence, primary + secondary action, 3 facts as plain text ("7 to 15 years · Arabic and English · no ads or public chat"); **a playable 3-choice mini-mission** (the robot-square demo already on the page) beside the H1 on desktop and under the buttons on mobile; Azouz greets inside the demo card | `Hero`, `MiniMission` (archetype A1 Pick, band B sizes), `Button` | `--usam-bg` background, world accent of the demo world; no orbs; LCP = H1 text (not an image) |
| Proof of learning | "What a mission looks like": 3 steps shown with real UI fragments (try → hint ladder → reflection), not icon cards | `StepStrip` | lead step larger than the other 2 |
| Worlds | 7 worlds (from `color.world`) as a horizontal snap rail on mobile, a 4+3 grid on desktop; each card shows world colour, name, one real mission title, band range | `WorldCard` | accent = world token; card radius `lg`; text ≥ 16 px |
| Companions | 1 hero companion + the band-valid crew row; the disclosure line ("Azouz is an AI helper…") visible | `CompanionIntro` | characters from `09_DATA/characters` only |
| Parents & safety | The parent report preview (real component in demo mode) + 4 safety commitments as a checklist with links to `/safety` and `/privacy` | `ReportPreview`, `Checklist` | |
| Final CTA | one sentence + primary action | | |
| Footer | §0.5 | | |
**Band variants:** the landing is band D chrome; the mini-mission inside uses band B target sizes (56 px).
**Mobile priority:** H1 → actions → facts → mini-mission. Worlds become a snap rail (not 7 stacked cards). Page height ≤ 4× desktop.
**Avatar companion:** inside the hero mini-mission card (speech bubble, 1 line). There is **no** floating "Ask Azouz" pill on public pages. Companion chat needs a child session.
**Forbidden here:** the decorative word strip under the hero; numbered eyebrows; the 4-card "01–04" grid; the pills that overflow at 375 px.

## 2. Public content pages `/worlds`, `/how-it-works`, `/characters`, `/parents`, `/safety` (template P-INFO)
| Region | Content |
|---|---|
| Page header | breadcrumb (Home › Page) · H1 · 1-sentence lead · optional in-page nav (chips that scroll to sections, ≥ 44 px) |
| Body | Sections of type: `FeatureRow` (media + text, alternating sides with logical properties), `Checklist`, `FAQ accordion`, `CardRail` |
| Closing | one contextual CTA (for example on /safety: "Read the privacy policy") |
**Rules:** max reading width 70 characters; body 16–18 px; each section has one idea. `/characters` shows each character with band chips, using the `_band_matrix` roles. `/worlds` shows all 7 worlds with real mission samples.
**Companion:** inline in `/characters` only (as content), never floating.

## 3. Legal and FAQ `/faq`, `/privacy`, `/terms`, `/cookies` (template P-DOC)
| Region | Content |
|---|---|
| Header | H1 · "Last updated" date (Western digits) · summary box "In short" (3 bullets) |
| Body | Table of contents (sticky on desktop at inline-start, collapsible on mobile) · numbered sections that really are numbered (legal) · `FAQ` uses native `<details>` |
| Footer | contact for privacy questions |
**Rules:** body 16 px, line-height token, 65-character measure. No companion. Same content in ar and en; no English-only paragraphs on the Arabic page.

## 4. Auth `/login`, `/signup`, `/forgot-password`, `/verify`, `/session-expired`, consent `/guardian/consent` (template P-AUTH)
**User + job:** a guardian signing in or creating the account that comes before any child profile.
| Region | Content |
|---|---|
| Shell | Minimal header (logo + language toggle + "back to site"); no full marketing nav |
| Card | H1 (task name), 1 sentence, form, primary button full width, secondary links (forgot / create account) as `<a>` ≥ 44 px |
| Aside (≥ 1024 px) | What happens next: 3 short steps + safety promise (no stock illustration) |
| Kids' entry | A clear separate path: "Are you a child? Ask your parent to open your space" → the child-profile picker after guardian login, and later a picture-password/PIN entry if approved (Decision needed) |
**Form rules:** visible labels; `autocomplete` (`email`, `current-password`, `new-password`, `name`); show-password toggle with `aria-pressed`; password rule shown **before** typing; inline errors under the field, linked with `aria-describedby`, plus a summary at the top with `role="alert"`; pending button state; 16 px inputs.
**States:** submitting, server error, rate-limited, email-sent (verify), expired link, session expired (one action: "Sign in again").
**Companion:** none. No floating pill. It must never cover the "forgot password" link.

## 5. Child app

### 5.1 Child home / world map `/app`, `/app/worlds` (template C-MAP)
**User + job:** a child (band A–D) picking what to do next in under 10 seconds.
**First-read object:** "Continue" (the next mission card) and the world map.
| Region | Band A | Band B | Band C | Band D |
|---|---|---|---|---|
| Top bar | avatar + mute + parent gate icon | same + name | same + search | same + notifications |
| Continue card | full width, picture + voice button, 1 word label + big play (64 px) | picture + title | title + world + skill | title + skill + estimated minutes |
| World map | 2 worlds visible (PRD first-run picks between 2), large tiles | up to 7 islands on a scroll map | 7 worlds grid + progress ring | list/grid toggle + mastery % |
| Companion | **full-body** companion at inline-start greeting by voice | side panel bubble | button (inline-start bottom) | button |
| Bottom nav | 3 items, icon + word | 4 items | 4 items | 4 items |
**Ethics:** no streak counters with loss copy; no "others are ahead"; "stop here" is always reachable.
**States:** first visit (companion intro + disclosure), loading map skeleton, offline (shows the last 3 downloaded missions), empty world ("coming soon" with an illustration, no fake lock count).

### 5.2 World hub `/app/worlds/:id`, `/app/coding`, `/app/ai`, `/app/english`, `/app/thinking`, `/app/creativity` (template C-HUB)
Header in the world accent colour; a level path (vertical on mobile, horizontal on desktop, from inline-start); mission nodes show state (new, in progress, done, review) with icon **and** text, not colour only; side panel with a "projects" teaser. Companion = the world host from `_band_matrix` (for example Codey for code).

### 5.3 Mission player `/app/missions/:id`, `/app/practice/session/:id`, `/app/thinking/challenge/:id`, `/app/coding/challenges/:id`, `/app/english/session/:id` (template C-PLAY)
**Always** `layout_archetypes.frame` + exactly one archetype:
```
┌ header: [exit] ……… [progress dots] ……… [mute] ┐   (RTL: exit at right)
│ instruction_bar: caption + replay voice        │
│ ┌ companion_dock ┐ ┌ archetype zones ─────────┐ │
│ │ A full body    │ │ A1…A10 per activity type │ │
│ │ B side panel   │ │ (math/code canvas = LTR) │ │
│ │ C/D button     │ └──────────────────────────┘ │
│ feedback_toast (above action bar, aria-live)   │
└ action_bar: [check] [I'm stuck] [undo] ────────┘
```
Rules: choices ≤ C1 limits (A 3, B 4, C 5, D 6); targets by band; feedback from `feedback_states.json` (no red, effort praise); hint ladder through "I'm stuck"; end screen shows the reflection prompt, then "stop here" (primary, inline-start) and "one more" (secondary). Nothing autostarts. 16 px safe padding; no countdown. Reduced motion → the celebration becomes a static badge.

### 5.4 Progress, portfolio, projects, stories, simulations, rewards (template C-LIST)
Header (title + filter chips) → content grid or list → detail page (C-DETAIL: media, steps, evidence, "what you learned"). Rewards page = personal collection and My Island; **`/app/leaderboard` must redirect to `/app/rewards`** with no ranking UI (C5). Progress shows "what I can do now" statements, not percentages only.

### 5.5 Companion chat `/app/companion`, `/app/conversations/:id`, `/app/characters/:id` (template C-CHAT)
Character header (band-valid character, disclosure line always visible at top) · message list with bidi isolation (`chat-bidi.css`) · suggested prompts as chips (≥ band target) · composer with a voice button; personal-info guard copy; no "I missed you" or guilt (copy_lexicon). Parent-visible transcript notice.

### 5.6 Onboarding and placement `/app/onboarding`, `/app/placement` (template C-FLOW)
One question per screen, progress dots, back available, voice for band A/B, companion full-body for band A, result page that explains the starting point in child language and offers "start" (primary) and "change" (secondary). First win ≤ 90 s (PRD).

### 5.7 Child settings `/app/settings` (template C-SET)
Large toggles: sound, voice speed, language, theme, reduced motion, text size. Anything account-related sits behind the parent gate (`parent-gate.jsx`).

## 6. Parent (guardian) dashboard `/guardian/*` (template G-DASH)
**User + job:** a parent checking, in 30 seconds on a phone, "Is my child learning, safely, and what should I do next?"
**First-read object:** a weekly summary sentence per child ("This week Omar finished 4 missions in Coding and practised loops"), then **one recommended action**.
| Region | Content |
|---|---|
| Header | child switcher (avatar + name), period selector (week/month) |
| Summary | sentence summary + 3 key numbers (time, missions, new skills); Western digits; `tabular-nums` |
| Recommended next step | one card with one action (set a goal, try a family mission, review a project) |
| Skills | mastery by world (bars with text values, not colour only); link to evidence |
| Safety & time | time limits, content settings, moderation notices (if any) |
| Reports | monthly report (guardian-monthly.jsx) with print/PDF |
**Charts:** colour + label + value; bars fill from inline-start; text alternative table.
**States:** no child yet (empty: "Add your first child" as the primary action), pending staff approval, consent missing, no activity this week (gentle, no guilt).
**Companion:** none (adult surface). Characters appear only as thumbnails in reports.

## 7. Admin, moderator, operations `/admin/*`, `/moderator/*` (template A-OPS)
**User + job:** staff (SUPER_ADMIN, ADMIN, CONTENT_EDITOR, SAFETY_MODERATOR, SUPPORT) clearing queues and checking content safely.
| Region | Content |
|---|---|
| Rail | sections filtered by role (deny-by-default, F3) |
| Page header | title · counts · primary action (one) · filters |
| Body | data table (sticky header, sortable, row = 48 px, keyboard row actions) or a review split view (item left/right by logical side, decision panel at inline-end) |
| Detail | drawer or page with an audit trail |
**Density:** compact (band D type, 44 px targets, 8/12 spacing). Status uses icon + text. Destructive actions need confirmation + reason, and the toast offers Undo when possible. The environment badge is always visible (prod/staging).
**Companion:** none.

## 8. Avatar companion placement (all surfaces)
| Surface | Placement | Size / behaviour |
|---|---|---|
| Public landing | inside the hero mini-mission card only | static illustration + 1-line bubble; no chat |
| Public info pages | `/characters` content only | — |
| Auth, legal, guardian, admin | **none** | — |
| Child home (C-MAP) | band A full body at inline-start bottom; B side panel; C/D 56 px button at inline-start bottom | ≥ band target; never overlaps the Continue card or the bottom nav (`bottom: calc(nav height + 16px)`) |
| Mission player (C-PLAY) | `companion_dock` per band (A full body, B side panel, C/D button) at inline-start | opens the hint/talk panel; mute respected |
| Chat (C-CHAT) | header avatar | disclosure line visible |
Only band-valid characters (`_band_matrix.json`); first open shows the AI disclosure; copy follows `copy_lexicon` (no guilt, no "I'm always here for you").

## 9. System states (every template)
| State | Pattern | Copy rule |
|---|---|---|
| Loading | skeleton of the final layout, show-delay 200 ms, min 400 ms; buttons keep their label + spinner | "…جارٍ التحميل" (ends with an ellipsis) |
| Empty | illustration from the world palette + 1 sentence + 1 action | say what to do, not what is missing |
| Error | inline (field) or panel (view): what happened + one action (retry/back); keep user input | never blame; kids' copy is in ar-EG (A/B) |
| Offline | top banner (`role="status"`) + cached content still usable | "You're offline. Your last 3 missions still work." |
| Not found (404) | real 404 status from the server for unknown routes (currently 200), H1, search and 3 links | |
| Permission | "Ask your parent" (child) / "Your role can't open this page" (staff) with the role name | |
| Success | toast `aria-live="polite"`, 4 s, dismissible, above the action bar | effort praise for kids |

## 10. New pages

### 10.1 Pricing `/pricing` (template P-PRICE). Not live yet; billing roles = SUPER_ADMIN/ADMIN (F3)
H1 + a 1-sentence promise ("no ads, no public chat") → plan cards (max 3; the recommended plan is marked by a text label, not only colour; price in EGP with Western digits and period; "what the child gets" + "what the parent gets" lists) → comparison table (real `<table>`, scrolls horizontally on mobile with the first column sticky) → FAQ → final CTA. **Forbidden:** countdowns, "limited time", "only N left" (copy_lexicon regex), pre-ticked add-ons, hidden cancellation. Kids never see pricing: the child app links go through the parent gate.

### 10.2 Guardian settings `/guardian/settings`, `/guardian/account` (template G-SET)
Grouped list (Profile, Children, Privacy & data, Notifications, Security (password, 2FA when P-63 lands), Danger zone). Each row is ≥ 56 px with label + current value + chevron (mirrored in RTL). The danger zone needs typed confirmation. Data export/delete flows link to the privacy policy.

### 10.3 Any other new page
1. Pick the nearest template above.
2. Write the design contract (UQ-00) with: user + job, first-read object, primary action, band, template id, responsive priority, states (§9), forbidden defaults (§0.4).
3. If no template fits, add a "Decisions needed" line and stop that part of the task. Do not invent a layout.
