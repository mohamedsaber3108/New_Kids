# VISIBLE_PRODUCT_PLAN: make the work visible to children and parents

Owner request, 2026-12-22. Written from a walk through the live site (kids.usamif.com, commit 27c159c) and the code on main (2b4d36b).
This plan **comes before T021**. It changes the order of AUTOPILOT, not its rules: same branches, PRs, flags, tests, reviewers, checker and green CI.

## Owner decisions, 2026-12-22 (these win over anything below)

1. **Rebuild is allowed.** Where a public page, the sign-in flow or the child app shell is weak, tear it down and rebuild it.
   Keep the backend engines, data, migrations, flags, tests and safety rules. Old screens that are replaced are deleted in the
   same PR, not left behind.
2. **Payments: Mastercard Payment Gateway Services (MPGS) through Bank of Alexandria, not Paymob.** The owner is a bank partner
   and will receive the merchant credentials (gateway host, merchant id, API password, API version). They go only into the
   vault or the server `.env`, never into chat, the repo, logs or tests. See VP-3.
3. **One logo, the best one.** No three options. Make one final logo (VP-4) and show it with screenshots; the owner can still ask
   for changes.
4. **Prices, decided** (Egyptian pounds, VAT included, digits as the kit rule says):
   | Plan | Price | What |
   |---|---|---|
   | Free | 0 | 3 missions per world without an account; with a free account, level 1 of every world and 10 practice items a day |
   | Child | 199 EGP a month, 1,990 a year | everything, 1 child |
   | Family | 299 EGP a month, 2,990 a year | everything, up to 4 children |
   Yearly = 10 months. One-time prepaid periods first (no auto-renew), reminder email 7 days and 1 day before the end. Recurring
   billing comes later only if the bank enables it. Prices live in the admin plans table (P-65), not in code.
5. **All missions must be visible and playable.** The kit has 2,688 mission briefs (168 levels × 16). All of them must appear on
   the platform and be playable. This is VP-10 and it starts in parallel with VP-1, not at the end.

## 0. Why

The backend has grown (mastery, FSRS, Elo, next best action, CMS, 168 levels, generators, control center), but a visitor still sees the
December site: 5 worlds with 4 or 5 missions each, companions drawn with text characters, and a sign-up that stops at "wait for
admin approval". In the old order, almost everything a child sees (T045 to T075) comes after the content factory and the voice work.
From now on **every phase must end with something a child or a parent can see and use**, shown with screenshots at 375 and 1280 in
Arabic and English.

## 1. What the owner sees today (facts from the live site)

| # | Problem | Where |
|---|---|---|
| F1 | Sign-up ends at "admin approval needed". A parent cannot add a child until a staff member approves by hand. Nothing tells the parent how long, and nothing invites them to try anything meanwhile | `/signup`, `server/app.mjs` guardian approval check |
| F2 | A child cannot open their own space. The parent must sign in with email and password every time, then open the child | `/login` text "children do not sign in here" |
| F3 | No "forgot password" page. `/forgot`, `/recover`, any unknown path show a generic "new page, choose from the menu" screen instead of a real 404 | router fallback |
| F4 | English labels on Arabic pages: "USAM KIDS / GUARDIAN SIGNUP", "SIGN IN", "FIVE LEARNING WORLDS", "MEET THE GUIDES" | `src/operations.jsx`, `src/public-journey.jsx` |
| F5 | Internal notes shown to the public: "manual operational approval", "replies are rule-based, not a live AI model", "linking to an AI model needs a production service" | landing, `/characters`, `/safety`, `/how-it-works` |
| F6 | The navigation logo is a small PNG (`public/brand/usam-navigation-logo.png`) next to the word "Kids". It does not read as a kids brand | header |
| F7 | Landing: no running animation at all (0 animations), icons are 16 to 20 px, world icons are text characters (Aa, { }, ✳, ✿, ◈), companions are text faces (● ● ⌣) | `/`, `/worlds`, `/characters` |
| F8 | Only the old 5 worlds and about 23 missions are visible. The 504 skills, 168 levels, 3 new worlds, generators and the new mission player are behind flags with no child screen | `/worlds` |
| F9 | `/pricing` says there is no payment and no plan. There is no free sample followed by a paid plan | `/pricing` |
| F10 | The engines (mastery, review, next best action, placement) do not show up as something a child or parent understands: no "today's plan", no review due, no skill map for the child | child home |

## 2. The order from now on

Finish the PR that is open. Then do VP-1 to VP-9 **before T021**, with VP-10 running in parallel from the start. Each VP is one branch `kit/vp-0X-<name>`, one PR, behind
a flag where it changes behaviour for existing users, with screenshots in `docs/execution/evidence/VP-0X/`.
After VP-9, continue with T021 and after, but move these forward: T048 practice screen (generators), T065 and T066 (companions
and avatar), T070 (all pages), T071 (child self-start), T073 (parent dashboard v2). Put each one right after the phase that unblocks it.

### VP-1 Sign-up and sign-in that work (fixes F1, F2, F3)
- Replace the manual admin approval with **email verification** (link valid 24 hours, resend limit). Keep manual approval as a
  flag `GUARDIAN_MANUAL_APPROVAL`, default OFF. The parent can add a child right after verifying.
- Parent consent step when adding a child: tick box plus the parent's password again (verifiable consent, logged in the audit).
- **Child sign-in on the family device**: after the parent signs in once, a "who is learning?" screen with each child's avatar;
  the child opens their space with a 4-digit code or a picture code the parent sets. The parent area needs the parent password
  again (the existing parent gate). Rate limits and lock after wrong tries.
- `/forgot-password` and `/reset-password` (one-time token, 30 minutes, does not reveal whether the email exists).
- A real 404 page with links back, and a 404 status from the server for unknown paths.
- Tests for every path, including expired links and wrong codes.

### VP-2 Free trial without an account (part of F9)
- Every world on `/worlds` gets a "Try 3 missions" button that plays real missions in the new mission player without an
  account. Progress stays in the browser only (no personal data, nothing sent except anonymous counts).
- After the third mission: a friendly screen "Save your progress: ask a parent to create a free account" with the sign-up link.
- The landing mini-mission becomes the first of these real missions.

### VP-3 Plans and payment (rest of F9), payment flag OFF
- Entitlements in the server: `FREE`, `CHILD`, `FAMILY` (prices and limits from the owner decisions above, stored in the plans
  table). One check function used by every route that serves missions. Locked missions show a lock and the plan that opens them.
- `/pricing` with the three plans, what each opens, and a parent-only checkout.
- Payment provider: **MPGS Hosted Checkout (Bank of Alexandria)**. The server creates a checkout session with the gateway, the
  parent pays on the bank's hosted page (3-D Secure), and the server confirms the order result from the gateway (server to
  server) before it grants the plan. Never trust the browser redirect alone. Idempotent by order id; no card data on our server.
  Adapter behind `PAYMENTS_PROVIDER=mpgs` with a mock gateway for tests and the bank's test environment for a dry run.
- Credentials: `MPGS_GATEWAY_HOST`, `MPGS_MERCHANT_ID`, `MPGS_API_PASSWORD`, `MPGS_API_VERSION` from the vault or `.env`.
  Write `docs/execution/PAYMENTS_SETUP.md`: where the owner types them on the server, and a 5-minute test with a bank test card.
- Receipts by email, a payments page for the parent, refunds by admin only (P-65 rules).
- Until the owner switches on `PAYMENTS_ENABLED`, every family keeps full access (`FREE_ACCESS` stays the default).

### VP-4 Brand: logo, fonts, icons (fixes F4, F5, F6, part of F7)
- Logo: make **one** final logo as SVG: an Arabic and Latin wordmark plus one symbol that works at 32 px, as the app icon and
  favicon, on light and dark. Friendly and rounded for children 7 to 15, readable, not babyish, not a copy of any known brand.
  Run it through the UI gate and impeccable checks, put it on `docs/execution/brand/logo.html` with screenshots in the header,
  the favicon and a phone home screen, and ship it.
- D-UI-1 is closed by this VP: propose the palette from the kit tokens with bright, warm colours for children and calmer
  colours for the parent area; headings in a rounded Arabic face (Baloo Bhaijaan 2, OFL) and body in Tajawal or Readex Pro (OFL),
  Latin in a matching rounded face. Self-hosted, subset, `font-display: swap`.
- Icons: one icon set (Phosphor or Tabler, MIT) at 24 px in lists and 32 to 48 px for actions children press. World icons become
  illustrated SVG, not text characters.
- Remove every English eyebrow from Arabic pages and every internal note from public pages (see F4, F5). Add a copy lint rule.

### VP-5 Landing and motion (F7)
- Rebuild the landing with the impeccable and UI gate checks: a hero with a real playable mission, the worlds as illustrated
  cards, the companions, the parent section, plans, trust. Motion with Motion (framer-motion, MIT) and Lottie or Rive for
  characters, following `src/kit/motion-tokens.json`, `prefers-reduced-motion` respected, Lighthouse performance 90 or more on mobile.

### VP-6 Companions you want to look at (F7, G16)
- Replace the text faces with 2D SVG or Rive characters for the 6 companions: bright colours, idle blink, happy, thinking,
  encouraging reactions, look age 6 to 15 by the slider in the kit (G16). The 3D avatar work (T065, T066) builds on the same
  character sheet later.

### VP-7 The learner journey from first visit to learning (F8, F10)
Make this path work end to end, with one browser test that walks it:
landing → sign-up → verify email → add child (age gives the band) → placement per world → child home → mission in mission
player v2 → reward and reflection → next best action → parent sees the summary.
- Child home shows: today's plan (next best action), reviews due (FSRS), streak, the level path per world, companions.
- The learner app reads missions from the CMS (closes G10) and shows the 168 levels and 3 new worlds behind `CURRICULUM_V2`.
- Generated practice gets its child screen now (move this part of T048 forward) behind `GENERATED_PRACTICE`.
- Parent home shows: what was learned this week, what needs review, time spent, the next step.

### VP-8 Content showcase: the owner and parents can see what exists (F8)
- Public `/curriculum`: every world, level and skill, with sample missions playable, and a lock on what needs a plan.
- Admin "preview as child" for any band, any mission, any generated item, without a child account.
- Admin content dashboard: counts by world, level, band, activity type, status (draft, reviewed, published), and the gaps.

### VP-10 All 2,688 missions on the platform (starts now, in parallel with VP-1)
Source: `03_CURRICULUM/briefs/<world>/Lxx.md` and `briefs.jsonl` (168 levels × 16 briefs), each with its knowledge card
(key idea, worked example, concrete model, misconceptions, accuracy notes).
1. **Visible at once:** import every brief into the CMS as a mission record with status `planned`: title, world, level, band,
   skill, objective, activity type. The level path, `/curriculum` and admin show all 2,688 with their status. A child sees a
   playable mission or a friendly "coming soon" card, never an empty level.
2. **Playable, batch by batch:** build each mission from its brief and card into the mission schema, using the activity types
   already built and the generators (math, code) where they fit. Kiro drafts them as factory drafts (`source: kiro-draft`), so no
   model API key is needed to start. Every mission must pass the kit checker, the knowledge-card check (nothing that contradicts
   the card), the activity-fit check, Arabic and English text checks, and the answer-key-not-in-client rule.
3. **Order:** level 1 of every world first (that is the free plan), then levels 2 to 24 world by world.
   One PR per level or per two levels (16 to 32 missions), with a coverage number in the PR title, for example `VP-10 math L01 16/16`.
4. **Review:** automatic checks on 100%; a human-style review on a random 10% of each batch by the reviewer agents; the owner can
   review any mission in "preview as child" (VP-8). Missions go `draft → reviewed → published`.
5. **Activity types not built yet** (block puzzle, debug fix, AI labs, simulations, situations): publish the mission with the
   nearest built type that keeps the same objective, record it in OPEN_GAPS, and upgrade it when that type lands. No mission
   stays unplayable because its preferred type is missing.
6. **Progress line** in every report: `missions playable N / 2688 (P%), published M`.
7. The factory (T022 onward) later takes over drafting with a model the owner binds in Admin; it re-checks the Kiro drafts, it
   does not throw them away.

### VP-9 Turn it on safely
- A demo family account (`demo` flag, staff only) with one child per band, so the owner can try everything on the live site.
- Write `docs/execution/FLAGS_TO_TURN_ON.md`: each flag, what changes, how to test it in 5 minutes, and how to turn it off.
- End with `DEPLOY NOW`.

## 3. Thirty features to add (each mapped to a VP or a kit task)

| # | Feature | Where |
|---|---|---|
| 1 | Email verification instead of manual approval | VP-1 |
| 2 | Child sign-in by avatar and 4-digit or picture code | VP-1 |
| 3 | Forgot and reset password | VP-1 |
| 4 | "Who is learning?" family switcher | VP-1 |
| 5 | Try 3 missions per world without an account | VP-2 |
| 6 | Free level per world, then plans | VP-3 |
| 7 | Child and Family plans, monthly and yearly, paid by card through MPGS (Bank of Alexandria) | VP-3 |
| 8 | Gift a plan or a code (coupon) | VP-3, P-65 |
| 9 | Public curriculum explorer with sample missions | VP-8 |
| 10 | Admin "preview as child" | VP-8 |
| 11 | Today's plan on the child home | VP-7 |
| 12 | Reviews due today (FSRS) | VP-7 |
| 13 | Skill map the child understands (stars per skill) | VP-7, T013 |
| 14 | Daily streak with a freeze day, no shame on a missed day | VP-7, T068 |
| 15 | Weekly parent email: learned, needs review, next step | VP-7, T073 |
| 16 | Parent screen time limits and quiet hours | exists, surface in VP-7 |
| 17 | Read aloud for every mission text (for children who do not read yet) | T059, move forward |
| 18 | Arabic diacritics toggle for young readers | VP-7 |
| 19 | Offline missions on the phone (PWA) | T074 |
| 20 | Certificates and a shareable (private link) portfolio | T075 |
| 21 | Projects gallery inside the family only | exists, surface |
| 22 | Avatar maker and companion choice | VP-6, T066 |
| 23 | "My island" room that grows with learning | T067 |
| 24 | Badges with clear criteria (Open Badges 3.0 data) | T068 |
| 25 | Live tutor with Socratic hints and red-team tests | T072 |
| 26 | Blocks to Python path for coding | T045 to T047 |
| 27 | Math with manipulatives (concrete, pictorial, abstract) | T048 |
| 28 | Train a model in the browser (image, sound, pose) | T051 |
| 29 | Story branching with ink | T057 |
| 30 | Accessibility settings: bigger text, dyslexia-friendly spacing, reduced motion, high contrast | VP-4, T070 |

## 4. Open-source projects to use or learn from

Check every licence file before adding a dependency, record it in the kit library list, and never ship a non-commercial or
unclear licence. "Learn from" means read the design, do not copy code.

| Area | Project | Licence (verify) | Use |
|---|---|---|---|
| Exercises | Khan/perseus | MIT, no outside support | learn from its item format and widgets |
| Coding | google/blockly | Apache-2.0 | block coding (T045) |
| Coding | pyodide/pyodide | MPL-2.0 | Python in the browser (T047) |
| Coding | codemirror/dev (CodeMirror 6) | MIT | code editor |
| Math | KaTeX/KaTeX | MIT | math rendering |
| Math | arnog/mathlive | MIT | math input for children |
| Math | jsxgraph/jsxgraph | LGPL-3.0 or MIT | interactive geometry |
| Physics | liabru/matter-js | MIT | simulations (T058) |
| Stories | inkle/ink and inkjs | MIT | branching stories (T057) |
| Motion | motiondivision/motion | MIT | UI motion (VP-5) |
| Motion | airbnb/lottie-web, LottieFiles dotlottie-web | MIT | light animations |
| Characters | rive-app/rive-wasm | MIT runtime | companions (VP-6) |
| 3D | mrdoob/three.js, pmndrs/react-three-fiber | MIT | 3D avatars (T065) |
| 3D | pixiv/three-vrm | MIT | avatar format |
| Games | phaserjs/phaser | MIT | mini games |
| AI lab | googlecreativelab/teachable-machine-community | Apache-2.0 | train the robot (T051) |
| AI lab | ml5js/ml5-library | MIT | friendly ML in the browser |
| Speech | openai/whisper, ggml-org/whisper.cpp | MIT | on-device speech input (T062) |
| Speech | alphacep/vosk-api | Apache-2.0 | offline speech input |
| Voice | OHF-Voice/piper1-gpl | GPL-3.0, voices have their own licences | only as a separate service; check every Arabic voice card (G17) |
| Review | open-spaced-repetition/ts-fsrs | MIT | already used |
| Tracing | CAHLR/pyBKT | MIT | compare our BKT |
| Tutoring | CAHLR/OATutor | MIT | learn from its hint design |
| Records | yetanalytics/lrsql | Apache-2.0 | xAPI learning record store, if needed |
| Badges | 1EdTech Open Badges 3.0 | open spec | badge data format |
| Auth | better-auth/better-auth | MIT | learn from its email verify and reset flows |
| Email | resend/react-email | MIT | parent emails |
| Flags | Unleash/unleash or growthbook/growthbook | Apache-2.0, MIT | if our flags outgrow the table |
| Analytics | umami-software/umami | MIT | private, cookie-free analytics |
| Offline | GoogleChrome/workbox | MIT | PWA (T074) |
| Moderation | unitaryai/detoxify | Apache-2.0 | second check for free text |
| Avatars | dicebear/dicebear | MIT code, each style its own licence | placeholder avatars |
| Icons | phosphor-icons, tabler/tabler-icons | MIT | VP-4 |
| Fonts | Baloo Bhaijaan 2, Readex Pro, Tajawal | OFL | VP-4 |
| Accessibility | dequelabs/axe-core | MPL-2.0 | already in tests |
| Payments | Mastercard Gateway (MPGS) Hosted Checkout, Bank of Alexandria | bank merchant agreement | VP-3 |
| Content | Illustrative Mathematics K-12 first edition (2019-2021) | CC BY 4.0 (v.360 is CC BY-NC: do not use) | math task ideas with attribution |
| Content | OpenStax | CC BY 4.0 | older band science and maths reading |
| Content | StoryWeaver (Pratham Books), African Storybook | mostly CC BY 4.0, check each story | open stories (T054) |
| Content | CS Unplugged | CC BY-SA 4.0 | unplugged coding ideas |

Do not use: tldraw (licence needs a key for production), GeoGebra apps (non-commercial terms), Khan Academy content
(CC BY-NC-SA), Code.org curriculum (CC BY-NC-SA), voice models trained on non-commercial data.

## 5. Owner items this plan adds

| # | What | Default until answered |
|---|---|---|
| O-VP3 | Put the Bank of Alexandria MPGS credentials on the server (`PAYMENTS_SETUP.md`), then switch on `PAYMENTS_ENABLED` after one test payment. Prices are decided above | Everyone keeps full access, payment flag OFF |
| O-VP4 | Look at the one final logo after it ships; ask for changes if needed | New logo ships |
| O-VP9 | Turn on the flags in `FLAGS_TO_TURN_ON.md` after trying them on the demo family | All OFF |

## 6. Report

After each VP: the screenshots, what a child or parent can now do that they could not before, tests, and
`DEPLOY NOW` or `NO DEPLOY NEEDED`.
