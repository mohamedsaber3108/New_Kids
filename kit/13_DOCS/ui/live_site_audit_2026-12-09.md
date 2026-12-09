# Live site UI audit: https://kids.usamif.com (2026-12-09)

> **Scope:** public pages only, read-only. No sign-in and no form submission. Source checked at GitHub `origin/main` `bdfe4c0` (read with `git show`; nothing was checked out or modified).
> **Method:** Playwright 1.64 (headless Chromium, one browser at a time), `deviceScaleFactor 1`, widths **375** (mobile, touch) and **1280**, languages **ar** and **en** (set through `localStorage['usamkids-lang']`, the site's own toggle key). There were 19 routes × 2 widths × 2 languages = 76 page loads, plus axe-core 4.x (WCAG 2.0/2.1/2.2 A+AA + best-practice), a focus-ring walk (14 Tab stops), target-size and font-size walks, PerformanceObserver (LCP, CLS), network byte counts, a reduced-motion pass and a clipped-text pass.
> **Evidence folder:** `C:/Users/moham/AppData/Local/Temp/claude/s/661185535296/scratchpad/ui_audit/`. Files are `<route>_<lang>_<width>.png` (first viewport) and `<route>_<lang>_<width>_full.png` (full page). Raw data: `audit_results.json`, `audit_log.txt`, `reduced_motion.json`. Crop evidence: `evidence_home_ar_375_hero_clip.png`, `evidence_home_en_375_hero_clip.png`.
> **Caveat:** in some `en_1280` first-viewport shots the page is scrolled a little, because the focus walk ran before the screenshot. Use the `_full.png` files for layout. LCP values are lab values on a fast desktop connection without throttling. They are **not** the Moto G Power / 4G number that D7 requires (UQ-36 must be measured with Lighthouse mobile).
> **Severity:** P0 blocks use or breaks a binding rule. P1 is a WCAG AA failure, a brand or RTL break, or a missing state. P2 is a polish, consistency or budget miss. P3 is minor.

## 0. Verdict (finish gate)
**Decision: HOLD.** The site has a real product idea on the landing page (a playable robot-square mini-mission and a parent progress preview). Keep those. But on a 375 px phone the hero clips its own sentence and fact pills. Contrast fails on every page (333 failing nodes). Navigation is built from `<button>`s (1 `<a href>` per page). Inputs are 13 px. Arabic pages show Arabic-Indic digits and English eyebrows. Unknown URLs return a soft 200 "new page". The visual system (dark green, cream, Tajawal and DM Sans, about 353 raw hex values) does not use the kit tokens.

**Keep** (it already serves the product):
- The robot-square mini-mission on `/` ("كيف يرسم الروبوت مربعًا؟" with 3 choices) is product-specific and shows the job. Make it the hero (UI-01).
- Visible focus rings: 14/14 Tab stops showed a ring on every page tested (`:focus-visible` 3 px).
- `prefers-reduced-motion` already works: 4 running animations become 0 (`reduced_motion.json`, `home_ar_1280_reduced_motion.png`).
- A "skip motion" button exists in the hero.
- `html lang/dir` switch correctly (ar/rtl, en/ltr). No horizontal scroll on any page.
- There is a `<main>` landmark and one `<h1>` on every page. Form fields have real `<label>`s and correct `autocomplete` (`email`, `current-password`, `new-password`, `name`).
- Login and signup state the guardian-first rule in plain language.
- A strict CSP (`script-src 'self'`) is live.

## 1. Top 5 problems
| # | Problem | Sev | Pages | Evidence |
|---|---|---|---|---|
| 1 | **Hero text and pills are clipped on mobile.** At 375 px the hero paragraph overflows the viewport. In ar its line box spans x = −144…355; in en it spans 20…550. The third fact pill is cut off. `overflow:hidden` hides it, so there is no scrollbar but the words are lost. The first thing a parent reads on a phone is broken. | **P0** | `/` ar+en | `home_ar_375.png`, `evidence_home_ar_375_hero_clip.png`, `evidence_home_en_375_hero_clip.png` |
| 2 | **Colour contrast fails everywhere:** 333 serious axe nodes across 76 loads. Examples: the "Kids" wordmark `#b07c3f` on white is 3.62:1. The headline accent `<em>` `#b78c4e` is 2.89:1. Kickers `#63846e` are 3.93:1. Step numbers `#8fa497` are 2.64:1. `/characters` en has 32 failing nodes. | **P1** | all | `audit_results.json` → `axe[color-contrast]`; `characters_en_1280_full.png` |
| 3 | **Navigation is built from buttons, not links.** Each page has exactly **1** `<a href>` (usamif.com) and 19–36 `<button>`s that call `history.pushState`. There is no open-in-new-tab, no link preview, weak crawlability, and screen readers announce "button". There is also no skip link. | **P1** | all | `audit_results.json` `anchors:1`, `skip:false`; source `src/main.jsx` (42 `onClick={()=>nav(...)}` buttons) |
| 4 | **Text and targets are too small for kids and phones.** On `/` there are 61–65 visible text nodes under 14 px, including sizes 7, 10 and 11 px. Footer links are 19 px tall and desktop nav items 23 px tall. Inputs use a **13 px** font, so iOS zooms on focus. The `.floating-guide` "اسأل عزوز" pill (141×63, fixed bottom) covers content, the ticker and the "نسيت كلمة المرور؟" link on `/login` at 375 px. | **P1** | all | `home_ar_375.png`, `login_ar_375.png`; `small24`/`tiny`/`inputs.fs` in `audit_results.json` |
| 5 | **Brand and rule drift from the kit.** Fonts are Tajawal + DM Sans (tokens say Baloo Bhaijaan 2 / Baloo 2). The palette is green and cream with about 353 raw hex values in `styles.css` (tokens: `#FFF9F0`, ink `#1F2430`, 7 world accents). There are **Arabic-Indic digits** "٧ إلى ١٥" on `/` and `/worlds` (style_guide requires 0–9). Arabic pages carry English eyebrows ("USAM KIDS / SIGN IN", "MEET THE GUIDES"). There are "Five worlds" versus 7 in the kit. `/characters` says "ستة رفاق" (six) above a grid of 15. | **P1** | all | `home_ar_1280.png`, `worlds_ar_1280_full.png`, `characters_ar_1280_full.png`, `login_ar_375.png` |

## 2. Findings per page

### 2.1 Landing `/`
| ID | Finding | Sev | Evidence | Fix direction |
|---|---|---|---|---|
| L-01 | The hero paragraph and the 3rd fact pill are clipped at 375 px in ar and en (see Top 1). | P0 | `evidence_home_*_375_hero_clip.png` | Remove the fixed width / negative inline offset on the hero copy column. Use `max-inline-size: 100%` and wrap the pills (`flex-wrap`). Gate UQ-16. |
| L-02 | The first-read object is a decorative mascot scene (orbs, ABC and ⌘ tiles), while the real proof (a playable mission) sits in section 4. The primary action is split between "ابدأ الاستكشاف" (header), "ابدأ الرحلة" and "اكتشف العوالم", with three different labels for the same intent. | P1 | `home_ar_1280.png` | Make the hero a playable mini-mission (archetype A1, band B targets). One primary CTA "ابدأ كولي أمر" and one secondary "جرّب مهمة الآن". `page_patterns.md` §1. |
| L-03 | Generic patterns: numbered eyebrows "01 / 02 / 03…", a 4 equal-card grid ("ادخل عالمًا / نفّذ مهمة / جرّب وافهم / اصنع مشروعًا") with mostly empty cards. On mobile these stack into about 1,100 px of white space. Mobile page height is 7,874 px versus 4,721 px on desktop. | P2 | `home_ar_375_full.png`, `home_ar_1280_full.png` | Replace with a 3-step strip built from real UI fragments. Worlds become a snap rail on mobile. UQ-03, UQ-27. |
| L-04 | Contrast: kicker, `<em>` accent and step numbers fail (12–17 nodes per load). | P1 | `audit_results.json` | Use token ink/ink_muted. Accent text only on colours that give ≥ 4.5:1. UQ-11. |
| L-05 | Arabic-Indic digits "من ٧ إلى ١٥ سنة" (twice). | P1 | `home_ar_1280.png` | Western digits in both languages (style_guide). UQ-21. |
| L-06 | The floating "اسأل عزوز" pill overlaps the static strip "اسأل · اكتشف · اصنع · شارك · انطلق" at the bottom of the first viewport and covers "انطلق". The strip is decoration that repeats the H2 sections. | P2 | `home_ar_1280.png` | Remove the floating pill from public pages (the companion lives inside the hero demo). Drop or merge the strip. UQ-28. |
| L-07 | Weight: 1,050 KB on first load. JS is 602 KB (entry chunk 442 KB, and it includes admin, moderator and guardian code because `main.jsx` imports every module statically with 0 `lazy()`). The logo PNG is 205 KB (1000×559) shown at 57×32, and it loads twice in the DOM. There are 8 font files (138 KB). | P2 | `audit_results.json` `bytes`, `big` | Route-split with `React.lazy` per area. Use resized derivatives of the official logo (orders 017/018 forbid redrawing it). Use 2 weights per family and subset. UQ-37. |
| L-08 | Five worlds are shown; the kit defines 7 (`design_tokens.color.world`: ai, code, eng, ent, ct, math, life). The landing world names (English, Coding, AI, Creativity, Thinking) do not match the kit ids. | P2 (Decision needed) | `home_ar_1280_full.png` | Owner decides whether the landing shows the 7 kit worlds now or after content exists. Never show a world with no missions. |
| L-09 | The floating guide's accessible name does not contain its visible text (`label-content-name-mismatch`, serious). | P1 | axe on every page | `aria-label` must start with the visible "اسأل عزوز", or drop the aria-label. UQ-15. |
| L-10 | CLS reaches 0.051 on `en_1280`. | P2 | `audit_results.json` | Reserve hero scene size; use font metric overrides. UQ-35. |

### 2.2 `/worlds`
| ID | Finding | Sev | Evidence | Fix |
|---|---|---|---|---|
| W-01 | H1 "خمسة عوالم" contradicts the 7-world kit (see L-08). Arabic-Indic digits "٧/١٥" appear 4 times. | P1 | `worlds_ar_1280_full.png` | Content decision + Western digits. |
| W-02 | 6–12 contrast failures. Card sub-labels are 11–13 px. | P1 | `worlds_en_1280_full.png` | Tokens, ≥ 16 px body. |
| W-03 | Mobile is 4,087 px tall (2× desktop) because desktop cards are stacked. | P2 | `worlds_ar_375_full.png` | Template P-INFO with a snap rail. |
| W-04 | CLS 0.082 on `en_1280`. | P2 | json | As L-10. |

### 2.3 `/how-it-works`, `/parents`, `/safety`
| ID | Finding | Sev | Evidence | Fix |
|---|---|---|---|---|
| H-01 | Same chrome problems (contrast 1–12 nodes, buttons as nav, 19–29 tiny text nodes, floating pill). | P1 | `how-it-works_*`, `parents_*`, `safety_*` | Shared fixes UI-03/04/05. |
| H-02 | `/parents` has no preview of the real report or dashboard. The parent's question "what will I see?" is answered in prose only. | P2 | `parents_ar_1280_full.png` | Embed the `ReportPreview` component in demo mode (page_patterns §2). |
| H-03 | `/safety` lists commitments but does not link to `/privacy` or `/cookies` in the body. | P3 | `safety_ar_1280_full.png` | Add contextual links as `<a>`. |

### 2.4 `/characters`
| ID | Finding | Sev | Evidence | Fix |
|---|---|---|---|---|
| C-01 | The H1 says **six** companions ("ستة رفاق" / "Six guides"); the grid below shows **15** (Azouz … Atlas). The copy contradicts the content. | P1 | `characters_ar_1280_full.png` | Copy from `09_DATA/characters` + `_band_matrix.json`. Group by band role (host / co / cameo). |
| C-02 | Character "art" is mixed: letter glyphs (A, L), Unicode symbols (⌘ ✦ ✿) and OS colour emoji (📚 🧩 🔬 🌍 🎨), so it renders differently per device. Only Azouz has an illustration elsewhere. There is no brand identity for 14 characters. | P1 | same | Commission character art from the locked sheets (C6). Until then use one consistent monogram style in the world colour. No OS emoji. |
| C-03 | en has 32 contrast failures (the most of any page). | P1 | `characters_en_1280_full.png` | Tokens. |
| C-04 | The English eyebrow "USAM KIDS / MEET THE GUIDES" appears on the Arabic page. | P2 | `characters_ar_1280_full.png` | Localise every eyebrow or remove it. UQ-23. |
| C-05 | One card shows a gold focus ring ("Luma") in the full screenshot because the focus walk left it there. The ring colour `#ddaa55` on white is below 3:1. | P1 | `characters_ar_1280_full.png` | Focus ring = `--usam-focus` `#2F6BFF` (≥ 3:1 on both backgrounds). UQ-12. |

### 2.5 `/faq`, `/privacy`, `/terms`, `/cookies`
| ID | Finding | Sev | Evidence | Fix |
|---|---|---|---|---|
| D-01 | Low-content pages (about 1,100 px desktop) that use the same marketing chrome. There is no "last updated" date, table of contents or "in short" summary. | P2 | `privacy_ar_1280_full.png`, `terms_*` | Template P-DOC. |
| D-02 | The FAQ is 3 static Q&As. It also repeats the "Azouz and five companions" count, which contradicts the 15 characters on `/characters`. | P2 | `faq_ar_1280_full.png` | Fix the count from `09_DATA/characters`. Use `<details>/<summary>` once there are more than 6 questions. |
| D-03 | 1–3 contrast failures, and the floating pill again. | P1 | json | Shared fixes. |

### 2.6 Auth: `/login`, `/signup`, `/forgot-password`, `/verify`, `/session-expired`
| ID | Finding | Sev | Evidence | Fix |
|---|---|---|---|---|
| A-01 | Input font is **13 px**, so iOS Safari zooms on focus. Inputs have no `name` attribute (password managers rely on it). | P1 | `inputs` in json; `login_ar_375.png` | 16 px, `name="email"` and others. UQ-14. |
| A-02 | The floating "اسأل عزوز" pill covers the "نسيت كلمة المرور؟" link at 375 px. A child companion on an adult form is also off-brand. | P1 | `login_ar_375.png` | No companion on auth (page_patterns §4, §8). |
| A-03 | The English eyebrow "USAM KIDS / SIGN IN" appears on Arabic pages. | P2 | `login_ar_375.png` | Localise or remove. |
| A-04 | The full marketing nav and the CTA "ابدأ الاستكشاف" are inside auth, which pulls users out of the task. | P2 | `signup_en_1280.png` | Minimal auth shell. |
| A-05 | The "Staff approval is required in this version" copy is honest but has no "what happens next / how long" step list. | P2 | `signup_en_1280.png` | Aside with 3 steps. |
| A-06 | Kids have no visible entry path: "الأطفال لا يسجلون الدخول هنا" with no link to where they do. | P2 (Decision needed) | `login_ar_375.png` | Add a "child space" explainer link; the child-entry method is an owner decision. |
| A-07 | LCP 2.6 s on `signup_en_1280` and 3.4 s on `session-expired_ar_375` in a fast lab, which is an outlier. Likely font or bundle blocking. | P2 | json | Measure with Lighthouse mobile (UQ-36), then route-split. |

### 2.7 Unknown URL (`/no-such-page`) and gated roots
| ID | Finding | Sev | Evidence | Fix |
|---|---|---|---|---|
| E-01 | **Soft 404.** It returns HTTP 200 with H1 "صفحة جديدة" / "A new page", an eyebrow that echoes the slug "USAM KIDS / NO-SUCH-PAGE", and generic cards. Search engines index junk, and users think the page exists. It also has a heading-order violation. | P1 | `no-such-page_ar_375.png`, json `status:200` | Real 404 page (page_patterns §9). The server returns 404 for unknown paths. Never echo the slug. |
| E-02 | `/app`, `/guardian` and `/admin` render the login form **inside** the protected URL (status 200, URL unchanged). After login the user stays on the right URL, which is good, but the page title and H1 say "Welcome back" under `/admin`, which leaks that an admin area exists. CLS on `/app` and `/guardian` `en_1280` was **1.0**: the layout jumps while the auth check resolves. | P2 | `app_en_1280.png`, `guardian_en_1280.png`, json `cls` | Redirect to `/login?next=/app` (public `noindex`), and reserve layout or show a skeleton during the auth check. UQ-29, UQ-35. |

### 2.8 Cross-page
| ID | Finding | Sev | Fix |
|---|---|---|---|
| X-01 | No skip link on any page. | P1 | UQ-15. |
| X-02 | Theme toggle (dark mode) exists. The dark theme is not in `design_tokens.json`, so there are two untested palettes. | P2 (Decision needed) | Either add dark tokens to the kit (owner) or remove the toggle until tokens exist. |
| X-03 | The language toggle shows "EN"/"ع" codes. Kids and parents read names better. | P3 | Show "English" / "العربية". |
| X-04 | The footer has 6 links at 19 px height, with 8 px gaps on mobile. | P1 | 44 px rows. UQ-13. |
| X-05 | `/app/leaderboard` exists as a route. It renders the Rewards page (no ranking found), but the URL name contradicts C5. | P3 | Redirect to `/app/rewards`. UQ-43. |
| X-06 | `aria-live` regions: 0 in `main.jsx`. Toasts and async errors are probably not announced (not verified behind login). | P1 (verify) | UQ-14, UQ-29. |

## 3. Behind sign-in, not seen (route list from source `origin/main`)
These pages could not be audited without signing in. Each needs the full UQ gate with **seed test accounts on a local or staging host** (task UI-12 and onward).

| Area | Routes (from `src/main.jsx` and the modules) | Component files |
|---|---|---|
| Child home and worlds | `/app`, `/app/worlds`, `/app/worlds/:id`, `/app/learn`, `/app/domains/:id`, `/app/skills/:id`, `/app/objectives/:id`, `/app/search`, `/app/notifications` | `main.jsx` (AppPage), `library.jsx`, `world-hubs.jsx`, `world-links.jsx` |
| Onboarding and placement | `/app/onboarding`, `/app/placement`, `/app/placement/result` | `main.jsx` (Onboarding), `placement.jsx` |
| Mission player and practice | `/app/missions/:id`, `/app/missions/coding-square`, `/app/practice`, `/app/practice/start/:id`, `/app/practice/session/:id`, `/app/challenges/*` | `main.jsx` (MissionRunner), `session-player.jsx`, `age-challenges.jsx` |
| World hubs | `/app/ai`, `/app/ai/{prompt-lab,bias-detective,hallucination-challenge,privacy-mission,ethics,evaluation,human-oversight}`, `/app/coding`, `/app/coding/{learn,lab,challenges,challenges/:id,project/:id}`, `/app/english`, `/app/english/{vocabulary,grammar,reading,listening,speaking,pronunciation,writing,stories}`, `/app/english/session/:id`, `/app/thinking/{computational,critical,problem-solving}`, `/app/thinking/challenge/:id`, `/app/creativity`, `/app/creativity/{create,gallery}` | `ai-topics.jsx`, `coding-challenges.jsx`, `english-lab.jsx`, `thinking-lab.jsx`, `labs.jsx` |
| Stories, simulations, projects | `/app/stories`, `/app/stories/:id`, `/app/simulations`, `/app/simulations/:id`, `/app/projects`, `/app/projects/new`, `/app/projects/:id`, `/app/portfolio`, `/app/portfolio/projects/:id` | `narratives.jsx`, `workshop.jsx`, `extra.jsx`, `main.jsx` (ProjectEditor/Detail) |
| Progress and rewards | `/app/progress`, `/app/progress/mastery`, `/app/progress/evidence`, `/app/progress/evidence/:id`, `/app/rewards`, `/app/rewards/shop`, `/app/achievements`, `/app/leaderboard` (→ Rewards) | `main.jsx` (RewardsPage), `extra.jsx` |
| Companions | `/app/companion`, `/app/characters`, `/app/characters/:id`, `/app/conversations`, `/app/conversations/:id` | `companions.jsx`, `chat-bidi.css` |
| Child settings | `/app/settings` | `main.jsx`, `parent-gate.jsx` |
| Guardian | `/guardian`, `/guardian/children`, `/guardian/children/:id`, `/guardian/goals`, `/guardian/recommendations`, `/guardian/settings`, `/guardian/account`, `/guardian/change-password`, `/guardian/consent` | `guardian-account.jsx`, `guardian-details.jsx`, `guardian-monthly.jsx`, `guardian-plans.jsx`, `operations.jsx`, `recovery.jsx` |
| Moderator | `/moderator`, `/moderator/queue`, `/moderator/cases/:id`, `/moderator/reports`, `/moderator/audit` | `moderation.jsx` |
| Admin | `/admin`, `/admin/overview`, `/admin/catalog`, `/admin/curriculum`, `/admin/curriculum/drafts(/:id)`, `/admin/curriculum-mapping`, `/admin/domains/:id`, `/admin/missions`, `/admin/missions/new`, `/admin/missions/:id`, `/admin/content-qa`, `/admin/analytics`, `/admin/insights`, `/admin/experiments(/:id)`, `/admin/operations`, `/admin/reports`, `/admin/guardians`, `/admin/guardians/pending`, `/admin/guardians/:id`, `/admin/audit`, `/admin/feature-flags`, `/admin/safety-policies`, `/admin/ai`, `/admin/ai/evaluations(/:id)`, `/admin/prompt-templates(/:id)`, `/admin/agents` | `admin-overview.jsx`, `admin-studio.jsx`, `admin-insights.jsx`, `admin-operations.jsx`, `agent-ops.jsx`, `operations.jsx` |

Source-level risks for these pages, to verify in their tasks:
- (a) `styles.css` holds about 353 unique raw hex values and many 11–13 px font sizes (37 × 13 px, 19 × 12 px, 18 × 11 px).
- (b) There is no `aria-live` in `main.jsx`.
- (c) Every area is in one bundle, with no `lazy()`.
- (d) The mission runner must be checked against FRAME + archetype (C3), the no-red rule and the no-autostart rule (C4).

## 4. Numbers (median of the 4 loads per route)
| Route | Lab LCP ms | Transfer KB | Contrast nodes | Text < 14 px | Targets < 24 px | Mobile ÷ desktop height |
|---|---|---|---|---|---|---|
| / | 1,100 | 1,036 | 9–17 | 61–65 | 8–13 | 1.67 |
| /worlds | 1,030 | 1,007 | 6–12 | 29 | 8–13 | 1.91 |
| /how-it-works | 1,000 | 1,011 | 6–12 | 29 | 8–13 | 1.81 |
| /characters | 1,080 | 1,007 | 1–32 | 49 | 8–13 | 2.13 |
| /parents | 1,160 | 1,007 | 1–2 | 19 | 8–13 | 1.37 |
| /safety | 990 | 1,007 | 1–2 | 19 | 8–13 | 1.34 |
| /login | 1,050 | 1,007 | 2–3 | 20 | 8–13 | 1.20 |
| /signup | 1,360 | 1,007 | 2 | 22 | 8–13 | 1.15 |
All pages: 1 `<a href>`, focus ring 14/14, no horizontal scroll, no console errors during load.
