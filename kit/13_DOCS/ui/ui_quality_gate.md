# UI Quality Gate (UQ)

> **Binding for every UI task (UI-xx, and any T### that touches `src/**/*.jsx|css`).** Run it **after every UI task, on every page the task touched, and on the landing page `/`**. Add the full public-page sweep (§3.3) before every release.
> Precedence: `10_GUARDRAILS/v4_amendments.md` > `09_DATA/design_tokens.json` / `layout_archetypes.json` / `copy_lexicon.json` / `style_guide.json` > this gate > third-party skills (`design_tools.md`).
> Verdict: **PASS** only if every P0/P1 item passes. P2 items may be waived only with a line in the evidence file (`docs/execution/evidence/<task>.md`) that names the item, the reason, and a follow-up task id. Default verdict is **HOLD**.
> Viewports: **375×812** (mobile, `isMobile`, `hasTouch`), **768×1024**, **1280×800**. Languages: **ar (RTL)** and **en (LTR)**. Language is set through `localStorage['usamkids-lang']` before load.
> Bands: when a page is child-facing, test with the learner band set to **A** and **D** (smallest and largest). Band A uses the 64 px target and the largest type scale.

## 1. Severity of a failing item
| Level | Meaning | Gate effect |
|---|---|---|
| P0 | Blocks use, breaks safety or ethics rules, content is unreadable or clipped, child-facing banned copy | HOLD, fix in the same PR |
| P1 | A WCAG 2.2 AA failure, a broken RTL mirror, a token violation in new code, a missing state | HOLD, fix in the same PR |
| P2 | A polish, consistency or performance budget miss | PASS allowed with a logged waiver and a follow-up task |
| P3 | A nice-to-have | Note only |

## 2. Gate items

Abbreviations: **PW** = Playwright script `scripts/ui-gate/run.mjs`. **AXE** = `@axe-core/playwright` with tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa`. **LH** = Lighthouse CI (`@lhci/cli`, mobile preset). **IMP** = `npx impeccable detect`. **CHK** = `kiro_checker` token lint. **MAN** = a manual check, recorded with screenshots in the evidence file.

### A. Product fit and design contract
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-00 | Every UI task starts with a **design contract** in `docs/execution/plans/<task>.md`. It names the user and their job, the first-read object, one primary action, the band(s), the archetype or page template from `page_patterns.md`, the responsive priority, the required states and the forbidden defaults. | It stops generic UI before code exists. | MAN: the plan file contains all 8 headings (`grep -c` of the headings = 8). | 8/8 headings present | P1 | Uizze anti-ui-slop process; page_patterns.md |
| UQ-01 | The first viewport (375 and 1280) shows the page's **first-read object** and **one primary action** without scrolling. | Kids and parents decide in seconds. | PW: the selector `[data-uq="primary-action"]` exists, is visible, and its `getBoundingClientRect().bottom <= innerHeight`. | true at 375 and 1280, ar and en | P1 | Finish-gate method; PRD first win ≤ 90 s |
| UQ-02 | Exactly **one** visually primary button per view region (filled `--usam-color-ink`/brand fill). Secondary actions are outline or text. | Hierarchy follows the decision. | PW: count elements with `data-variant="primary"` that are visible in the viewport. | ≤ 1 per viewport | P2 | Vercel guidelines (hierarchy); Taste rule |
| UQ-03 | No **forbidden generic defaults**: decorative numbered "01/02/03" section eyebrows, equal-weight 4-card feature grids without a lead item, gradient blobs or glass panels with no product meaning, filler stats, stock "Get started" copy. | Interchangeable UI hides the product. | IMP findings + MAN check against the list in page_patterns.md §0.4. | 0 IMP "slop" findings in changed files; MAN sign-off | P2 | Uizze/Taste/Impeccable; F7 |
| UQ-04 | Nothing is copied from a third-party product (layout, illustration, copy, name). | Amendment F7. | MAN: the evidence file states the origin of every new asset (`09_DATA`, internal designer, or OFL/MIT library with licence). | 100 % assets with origin | P0 | v4 F7 |

### B. Tokens and brand
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-05 | Changed CSS/JSX uses **tokens only**: CSS variables generated from `design_tokens.json` (`--usam-*`). No raw hex, `rgb()` or `hsl()`, no `px` font sizes, no `px` spacing outside the 0/4/8/12/16/24/32/48/64 scale. | One brand, and the checker can enforce it. | CHK (`tokens-only UI`) + `node scripts/ui-gate/token-lint.mjs <changed files>` | 0 violations in changed lines | P1 | design_tokens.json rule; TDR-008; C3 |
| UQ-06 | Fonts: Arabic `Baloo Bhaijaan 2` → Cairo → Tajawal → system-ui. Latin `Baloo 2` → Nunito → system-ui. Mono `JetBrains Mono`. Self-hosted (OFL), `font-display: swap`, subset to Arabic + Latin. | Brand identity, licence, no third-party font CDN. | PW: `document.fonts` contains the loaded family. Computed `font-family` of `h1`, `p` and `button` starts with the token family for the active language. | 100 % of sampled nodes | P1 (once UI-02 has shipped; P2 before) | design_tokens.font |
| UQ-07 | Colours: page background `color.bg`, surfaces `color.surface`, text `ink`/`ink_muted`, world accents only from `color.world.*`, feedback only from `color.feedback.*`. **Wrong answers never use red.** | Brand + the C5 ethics rule. | CHK + PW: computed colour of `[data-feedback="try_again"]` equals `#5B6275`. Grep finds no `--red`/`#e5`-style error colour in child routes. | 0 violations | P0 (red on a wrong answer) / P1 | design_tokens.color; feedback_states.json |
| UQ-08 | Radius only `sm 8 / md 14 / lg 22 / pill 999`. Nested radius is concentric (inner = outer − padding). Elevation only from the 3 tokens. | Visual rhythm. | token-lint + MAN spot check | 0 raw radius/shadow values in changed lines | P2 | tokens; make-interfaces-feel-better |
| UQ-09 | Logo: the USAM mark is always rendered by `src/ui/UsamLogo.jsx` from the **official files**. Owner orders 017 and 018 forbid tracing or redrawing it. Serve **resized derivatives** of the official PNG (pixel-exact downscale at 1× and 2× of display size, PNG or WebP, through `srcset`). No logo response is above 15 KB. | Brand + weight (the live 1000×559 PNG is 205 KB and displays at 57×32). | PW network: logo responses ≤ 15 KB, `naturalWidth ≤ 2.5 × displayed width`. | true | P2 | live audit 2026-12-09; UsamLogo.jsx header |

### C. Accessibility (WCAG 2.2 AA)
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-10 | **No axe violations** of impact serious/critical. | Legal and ethical baseline. | AXE on every page × viewport × language | 0 serious/critical. Moderate/minor are listed in evidence. | P1 | WCAG 2.2 AA |
| UQ-11 | Text contrast ≥ **4.5:1** (≥ 3:1 for text ≥ 24 px, or bold ≥ 18.66 px). UI component and focus-ring contrast ≥ **3:1**. That includes text on images and gradients, and pills on dark heroes. | Young readers, sunlight on phones. | AXE `color-contrast` + PW screenshot pixel sampling for text over images | 0 failures | P1 | WCAG 1.4.3, 1.4.11; tokens.contrast |
| UQ-12 | **Focus visible** on every interactive element: `:focus-visible` ring of 3 px `color.focus` (#2F6BFF), offset 2 px, never hidden by a sticky header or by the companion button. | Keyboard and switch users. | PW: Tab through the first 30 stops and assert each has `outline-width ≥ 2px` or a box-shadow ring. Its rect must not intersect the header or `[data-companion-dock]`. | 30/30 | P1 | WCAG 2.4.7, 2.4.11 (2.2); Vercel "Clear focus" |
| UQ-13 | **Touch targets**: interactive elements ≥ **44×44 px** on public, parent and admin pages. Child pages use the band token: **A 64, B 56, C 48, D 44**. Inline text links inside sentences are exempt. | Small hands, motor skill (WCAG 2.5.8 sets 24 px; we use the stricter token). | PW: bounding box of `a[href],button,input,select,textarea,[role=button]` that are visible and not inline-in-paragraph | 0 below threshold | P1 | tokens.touch_target_px; WCAG 2.5.8; Vercel 44 px |
| UQ-14 | Every input has a visible `<label>` (not only a placeholder), the correct `type`, `autocomplete`, `name` and `inputmode`. Font size ≥ 16 px on mobile. Errors are linked with `aria-describedby` and announced with `aria-live="polite"`. | Forms are where parents drop off. | AXE `label` + PW: computed `font-size ≥ 16px` at 375; attributes present | 100 % of inputs | P1 | WCAG 1.3.1, 3.3.1, 3.3.2; Vercel forms |
| UQ-15 | Semantics: one `<h1>` per page, no skipped heading levels, `<main>` landmark, a skip link to `#main`, `<a href>` for navigation and `<button>` for actions. Icon-only buttons have an `aria-label`. Decorative glyphs (✦ ✳ ◈ ●) are `aria-hidden`. The accessible name contains the visible label. | Screen readers, SEO, new-tab and back behaviour. | PW: `h1` count = 1, heading sequence has no jump > 1, `main` exists, `a[href^="#main"]` exists. Count elements with an `onclick` navigation role=button = 0. AXE `label-content-name-mismatch` = 0. | all true | P1 | WCAG 1.3.1, 2.4.1, 2.5.3; Vercel "links for navigation" |
| UQ-16 | Zoom and reflow: no `maximum-scale`/`user-scalable=no`. At 320 px CSS width and at 200 % text zoom, no content is clipped and nothing scrolls horizontally (except LTR code/maths canvases). | WCAG 1.4.4, 1.4.10. | PW: viewport 320 → `scrollWidth ≤ clientWidth`, and every text node's rect lies inside `[0, innerWidth]`. Repeat with `document.documentElement.style.fontSize='200%'`. | 0 clipped text nodes | P0 (clipped text) | WCAG 1.4.10; live audit |
| UQ-17 | Speech and media: every voiced line has an on-screen caption. A replay button is ≥ the band target. Autoplay audio is off until the child taps. A mute control sits in the frame header. | Hearing access, classrooms. | PW on the mission player: `[data-caption]` is present for each `[data-voice-line]`. `audio.autoplay` is false. | 100 % | P1 | layout_archetypes.frame; WCAG 1.2 |

### D. RTL and language
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-18 | `html[lang][dir]` matches the active language (`ar`/`rtl`, `en`/`ltr`) and changes on toggle without a reload. | Screen-reader voice, mirroring. | PW: toggle, then read `documentElement.lang`/`dir` | correct in both | P1 | TDR-007 |
| UQ-19 | Layout uses **logical properties only** (`margin-inline-start`, `padding-inline`, `inset-inline-*`, `text-align: start`). No `left`/`right` in changed CSS except inside LTR canvases. Directional icons (arrows, chevrons, back) mirror in RTL. Media controls, clocks, graphs and code are not mirrored. | A correct RTL mirror. | token-lint rule `no-physical-direction`. PW: in ar, the back button's icon `transform` includes `scaleX(-1)` or it uses the RTL glyph. Screenshot diff of the mirrored layout. | 0 physical props in changed lines | P1 | layout_archetypes.rule; Vercel i18n |
| UQ-20 | Maths and code canvases stay **LTR inside the RTL frame** (`dir="ltr"` + `unicode-bidi: isolate`). Mixed Arabic/English text uses `<bdi>` or `dir="auto"`. | Numbers and code must read correctly. | PW: `[data-canvas="math"],[data-canvas="code"]` have `dir=ltr` | 100 % | P1 | layout_archetypes.rule |
| UQ-21 | Numerals are **Western digits 0–9 in both languages**. Arabic-Indic digits (٠–٩) never appear in UI text. | style_guide.numerals (the live site shows "٧ إلى ١٥"). | PW: `document.body.innerText` must not match `/[٠-٩]/`. Grep the changed source. | 0 matches | P1 | style_guide.json numerals |
| UQ-22 | Copy: no phrase or pattern from `copy_lexicon.banned_*` appears in any child-facing string. Praise targets effort or strategy. Egyptian register only in `say`/`feedback` for bands A/B. Titles are MSA. | Ethics (C5) and register rules. | `node scripts/ui-gate/copy-lint.mjs` over the `tr()` strings in changed files + PW innerText scan | 0 banned hits | P0 | copy_lexicon.json; style_guide.json |
| UQ-23 | ar/en parity: every visible string has both languages. English pages show no Arabic UI chrome and vice versa (user content is exempt). | Bilingual promise. | PW: in en, `innerText` of `header, nav, footer, main h1-h3, button` has no `[؀-ۿ]`, and the reverse for ar (allowing the "USAM"/"Kids" brand words). | 0 leaks | P2 | TDR-007 |

### E. Typography, spacing, layout
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-24 | Body text uses the band type scale (`type_scale_rem`). Public and parent pages use **band D** sizes or larger: body ≥ **16 px**. No visible text under **14 px** except legal footnotes (≥ 12 px, max 1 per view). Arabic line-height 1.7, Latin 1.5. | Readability for ages 7–15 and for parents on phones. | PW: walk the text nodes and record computed font sizes. | 0 nodes < 14 px (except `[data-uq="fineprint"]` ≥ 12 px) | P1 | tokens.type_scale_rem, line_height |
| UQ-25 | Line length 45–75 characters (Latin) and 35–70 (Arabic) for paragraphs. `text-wrap: balance` on headings, `pretty` on paragraphs. | Readability. | PW: paragraph width ÷ average character width | 95 % of paragraphs in range | P2 | Vercel typography |
| UQ-26 | Spacing is on the 4-pt token scale. Section rhythm is consistent: vertical gap between sections = 48 or 64, inside cards = 16 or 24. | Rhythm, less "cards floating in white". | token-lint + MAN | 0 off-scale values in changed lines | P2 | tokens.space_px |
| UQ-27 | Mobile does not just stack desktop cards. Each page in `page_patterns.md` declares what collapses, scrolls horizontally (with snap) or moves to a detail view. Mobile page height ≤ **4×** desktop height. | The live landing is 7,874 px on mobile versus 4,721 px on desktop, with mostly empty cards. | PW: `scrollHeight` at 375 ÷ at 1280 | ≤ 4.0 for public pages, and the MAN contract is followed | P2 | finish-gate method |
| UQ-28 | Floating elements (the companion button, cookie bar, toasts) never cover content, primary actions or focus. They respect safe areas (`env(safe-area-inset-*)`) and sit inside the 16 px safe padding. | The live "اسأل عزوز" pill overlaps the hero and the ticker. | PW: for each fixed element, its rect must not intersect `[data-uq="primary-action"]`, `h1` or the focused element at any scroll position (sampled every 400 px) | 0 intersections | P1 | layout_archetypes.frame.safe_area |

### F. States and feedback
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-29 | Every data view has **loading, empty, error, offline, and success** states, designed from `page_patterns.md` §9. Loading uses a skeleton matching the final layout, shown after 150–300 ms and visible for at least 300 ms. Errors say what happened and offer one action. Kids' errors never blame. | No blank screens, no flicker. | PW with route interception: delay 2 s → skeleton; 500 → error component; `[]` → empty component; `context.setOffline(true)` → offline banner. Each is a screenshot in evidence. | 5/5 states per data view | P1 | Vercel loading; feedback_states.json |
| UQ-30 | Buttons that trigger async work show a pending state and keep their label ("…جارٍ الحفظ"). They are disabled while pending, and a double submit is impossible. | Trust, no duplicates. | PW: click twice quickly → 1 request | 1 request | P1 | Vercel "Loading buttons" |
| UQ-31 | Feedback after an answer uses `feedback_states.json` visuals and copy. No red. "Stop here" appears before "next". The next mission never autostarts. | C4, C5. | PW on the mission player: answer wrong → `[data-feedback=try_again]` colour token. After completion, `[data-action=stop-here]` is present and no navigation happens within 10 s. | all true | P0 | v4 C4/C5 |

### G. Motion
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-32 | Durations and easings come only from `motion` tokens (80/160/240/400/900 ms; `standard`, `bounce`). Enter animations use ease-out (`standard`). Only `transform` and `opacity` are animated. Nothing animates `width/height/top/left`. | Smooth on low-end Android, no jank. | token-lint (`transition`/`animation` values) + Emil `review-animations` skill on changed files | 0 off-token values | P2 | tokens.motion; Emil Kowalski rules |
| UQ-33 | `prefers-reduced-motion: reduce` turns off all non-essential motion. Celebrations become a static badge. No parallax, no auto-moving tickers. | Vestibular safety, focus. | PW with `reducedMotion:'reduce'`: `document.getAnimations().filter(a=>a.playState==='running').length === 0` after 1 s, and the screenshot shows the static badge. | 0 running | P1 | tokens.motion.reduced_motion; WCAG 2.3.3 |
| UQ-34 | Anything that moves on its own for more than 5 s (marquee, hero loop) has a pause control that is ≥ the target size, or stops after 5 s. | WCAG 2.2.2. | PW: elements with infinite animations → a sibling `[data-uq="pause-motion"]` exists | 100 % | P1 | WCAG 2.2.2 |
| UQ-35 | Cumulative Layout Shift < **0.05** for each route, including during font swap and image load. | Kids tap the wrong thing when the layout jumps. | PW PerformanceObserver `layout-shift` + Emil `fix-layout-shift/scripts/shifts.cjs` | < 0.05 | P2 | Core Web Vitals; Emil |

### H. Performance
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-36 | LCP ≤ **2.5 s** on the Moto G Power profile with 4G throttling, for `/` and every child home route. | Egyptian mobile networks. | LH mobile preset (`--preset=perf`, 3 runs, median) | ≤ 2500 ms | P1 | v4 D7 |
| UQ-37 | Weight budget per public route on first load: JS ≤ **250 KB** compressed (the entry chunk; others are route-split), CSS ≤ **50 KB**, fonts ≤ **120 KB** (subset, two weights per family), images above the fold ≤ **100 KB** total. No image is served more than 2× its displayed size. | The live site ships 602 KB JS (one 442 KB entry chunk that includes admin code), a 205 KB PNG logo shown at 57×32 px, and 8 font files (138 KB). | PW network sizes + `vite build` report (`scripts/ui-gate/budget.mjs`) | all within budget | P2 | Vercel performance |
| UQ-38 | Images have `width`/`height` (or `aspect-ratio`), use `loading="lazy"` below the fold and `fetchpriority="high"` for the LCP image, use AVIF/WebP, and have meaningful `alt` (or `alt=""` if decorative). | CLS, data cost, accessibility. | PW: `img` attributes; AXE `image-alt` | 100 % | P2 | Vercel; WCAG 1.1.1 |
| UQ-39 | No console errors on load or interaction. CSP is respected (no inline-script violations). | Errors hide real failures. | PW `page.on('console')` error count | 0 | P2 | Vercel guidelines; strict CSP `script-src 'self'` is live and must stay |

### I. Finish gate and automation
| ID | Rule | Why | How to test | Pass threshold | Sev | Source |
|---|---|---|---|---|---|---|
| UQ-40 | **Finish-gate review**: a reviewer agent (`UI Finish-Gate Reviewer` + `Accessibility Auditor`) reads the design contract and the screenshots (375/1280 × ar/en + states), then writes PASS or HOLD with evidence. It also lists 3 decisions explained by user work, not by component defaults. | It catches what scripts cannot. | MAN: the evidence file has a `## UI Finish Gate` section with Decision, Evidence, Required, Keep. | Decision = PASS | P1 | Uizze finish gate; reviewer persona |
| UQ-41 | Impeccable detector findings on `src/` do not increase versus the baseline `docs/execution/ui-baseline/impeccable.json`. Findings in files the task changed = 0. | A ratchet: the codebase only gets better. | `npx impeccable detect --json src/` → `scripts/ui-gate/impeccable-budget.mjs` | Δ ≤ 0 overall; 0 in changed files | P2 | Impeccable CLI |
| UQ-42 | Visual regression: screenshots of touched pages at 375/1280 × ar/en are attached and compared with the previous main build. Unexplained diffs > 0.5 % of pixels are reviewed. | Prevents accidental changes to pages the task did not touch. | `scripts/ui-gate/run.mjs --compare` (pixelmatch) | every diff explained | P2 | — |
| UQ-43 | Child-safety UI: no leaderboards, countdowns in core learning, random rewards, streak-loss copy, or push prompts to children. Any route named like these must render the ethical alternative (for example personal progress), not a ranking. | v4 C5. | PW: on `/app/*`, `innerText` must not match `/(ترتيب|المتصدرين|leaderboard|rank #|ثواني? فاضلة)/i`. Grep the source for countdown timers in mission components. | 0 | P0 | v4 C5; PRD §7 |
| UQ-44 | Companion placement follows `page_patterns.md` §8 and `_band_matrix.json` (band-valid character only). It shows the AI disclosure line on first open and never uses guilt copy. | C2, C6, copy lexicon. | PW: `[data-companion-dock]` position matches the band rule. Its character id is allowed for the band in `_band_matrix.json`. The first open shows `[data-disclosure]`. | all true | P1 | layout_archetypes.companion_dock; C2 |

## 3. How to run

### 3.1 Files Kiro creates once (task UI-00)
```
scripts/ui-gate/run.mjs              # PW + AXE: routes × viewports × langs; writes docs/execution/evidence/<task>-ui/{*.png, report.json}
scripts/ui-gate/token-lint.mjs       # UQ-05/08/19/26/32 on changed lines (git diff origin/main)
scripts/ui-gate/copy-lint.mjs        # UQ-21/22 on tr() strings
scripts/ui-gate/budget.mjs           # UQ-37 from vite manifest + network log
scripts/ui-gate/impeccable-budget.mjs# UQ-41
scripts/ui-gate/routes.json          # public + child + guardian + admin routes, with the seed login used for gated routes (test accounts from seed files only)
lighthouserc.json                    # UQ-36
package.json scripts:
  "ui:gate":       "npm run build && node scripts/ui-gate/run.mjs --changed && node scripts/ui-gate/token-lint.mjs && node scripts/ui-gate/copy-lint.mjs && node scripts/ui-gate/budget.mjs"
  "ui:gate:full":  "npm run build && node scripts/ui-gate/run.mjs --all && npx lhci autorun"
```
Dev dependencies, all MIT or Apache-2.0, pinned exact: `@axe-core/playwright`, `playwright`, `pixelmatch`, `pngjs`, `@lhci/cli`, `impeccable`.

### 3.2 After every UI task
```bash
npm run ui:gate                                   # exit 0 required
npx impeccable detect --json src/ > /tmp/imp.json || test $? -eq 2
node scripts/ui-gate/impeccable-budget.mjs /tmp/imp.json
```
Then the reviewer writes the UQ-40 section. The evidence file lists every UQ id with PASS, FAIL or WAIVED (and the reason).

### 3.3 Before every release
`npm run ui:gate:full` on all routes in `routes.json` (public routes without login; gated routes with the seed test accounts on the local or staging host only). The release is blocked if any P0/P1 fails.

### 3.4 Evidence template (append to `docs/execution/evidence/<task>.md`)
```markdown
## UI Quality Gate
| UQ | Result | Evidence |
|---|---|---|
| UQ-01 | PASS | evidence/T0xx-ui/home_ar_375.png |
...
## UI Finish Gate — <page>
Decision: PASS | HOLD
Evidence: ...
Required before PASS: ...
Keep: ...
Three decisions explained by user work: 1… 2… 3…
```
