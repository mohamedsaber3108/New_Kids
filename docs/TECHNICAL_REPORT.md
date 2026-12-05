# USAM Kids: Technical Report (Full Platform)

## Executive Summary

USAM Kids is a bilingual (Arabic and English) learning platform for children aged 7 to 15, with strong controls for their guardians. A child learns through short missions in five learning worlds. A guardian sees progress, sets limits and gives or withdraws consent. Staff review content and keep the platform safe.

The product is built and running in production. It has a React front end, a small Node.js API with an embedded SQLite database, and two containers behind a reverse proxy on a Linux virtual machine. Releases go out with one script that takes a backup first, health-checks the new version, and rolls back by itself if the start fails.

What stands out:

- Child safety is part of the design: a parent gate before a child can reach guardian pages, a chat privacy filter, guardian consent, time limits, an audit trail for staff reads of child data, and a guardian data export and deletion.
- Arabic and right-to-left layout are first-class, not an add-on.
- Payments, live AI replies and voice playback are built behind switches and are **not switched on**. This report says so wherever they appear.
- Quality gates are strict: lint with accessibility rules, a secret scan over the full history, 246 unit test cases, 4 end-to-end suites and real-browser checks.

The production site was checked after the latest release: the readiness endpoint answers "ready" and the staff API refuses unauthenticated calls. Many individual screens are merged and deployed but still wait for a manual browser check by the owner (see Current Status).

## System Inventory

All numbers below were counted from the code on the main branch. Nothing here is estimated.

| Item | Count | How counted |
|---|---|---|
| Apps | 1 web app (single-page) plus 1 API service | One Vite project in `src`, one Node server in `server` |
| Screens and pages | 164 documented routes: 26 public and sign-in, 75 learner, 12 guardian, 5 moderator, 46 admin | Rows of the route matrix document, which is generated from the audit list. It lists screens, including some marked partial. |
| API route handlers | 88 | Route matchers in the API entry file (exact paths and path patterns). Several serve more than one HTTP method. |
| API route groups | 10 (see Backend) | Grouped by path prefix |
| Backend modules | 12 source files: API entry, config, database, migrations, backup, restore, analytics, 2 engines, 3 providers | `.mjs` files under `server` |
| Front-end component files | 32 React files | Files ending in `.jsx` under `src` |
| Front-end data and logic modules | 17 JavaScript modules, 7 style sheets and 1 motion token data file | Files under `src` |
| Database tables | 36 (30 in the base schema, 5 added by migrations 2 to 4, 1 by migration 7) plus a migration ledger | Table creation statements in the database and migration files |
| Migrations | 7 | Entries in the migration list |
| Integrations | 6 (email, live AI, payments, voice playback, fonts and icons, secret scanning) | See Integrations |
| Background jobs | 1 in the API (hourly cleanup of expired records) | Interval timers in the server |
| Scheduled tasks | 1 (hourly backup timer on the host) | Timer and service files in `deploy` |
| CI workflow jobs | 3 (verify, secrets, docker), with 5 steps in verify and 2 in docker | Workflow file |
| Test files | 57 (53 unit and 4 end-to-end) | Files under `tests` |
| Unit test cases | 246 | `test(` and `it(` calls in the unit test files |
| Merged pull requests | 43 | GitHub pull request list, state merged |
| Commits on main | 166 | Commit count of the main history |
| Missions | 38 (23 base and 15 extended) | Mission lists in the data and curriculum files |
| Companions | 15 | Companion list in the data file |

Two further items sit in the repository but are not part of the shipped product: a site-reconstruction developer tool (its own 11 test files) and the documentation set.

## Product Overview

**Problem.** Parents of school-age children in Arabic-speaking homes find few learning products that are native Arabic, safe for children, and honest with guardians about what the child did. Many products collect child data freely, show unfiltered chat, or offer no real control over time and content.

**Solution.** USAM Kids gives each child a guided path of short missions across five worlds. It keeps the guardian in charge: the guardian creates child profiles, sets limits, decides about optional features, reads reports, and can export or delete the child's data.

**Target users and roles.**

| User | Role in the system | What they can do |
|---|---|---|
| Visitor | none | Reads the public pages and the worlds before signing up |
| Child (learner) | LEARNER | Plays missions, answers questions, uses hints, builds projects, talks to a companion, sets a daily goal |
| Guardian | GUARDIAN | Registers, verifies email, gives consent, adds children, sets limits, reads insights and the monthly report, exports or deletes child data, changes password |
| Safety staff | MODERATOR (staff role SAFETY_MODERATOR) | Reviews reports and the moderation queue, reads the moderation audit |
| Admin staff | ADMIN (staff roles SUPER_ADMIN, ADMIN, CONTENT_EDITOR, SUPPORT) | Reads platform numbers, approves guardians, manages content and experiment drafts, flags, staff roles and the audit log. CONTENT_EDITOR and SUPPORT can reach only a short list of admin routes. |

**Main journeys.**

1. A visitor reads the landing page and the world pages, then registers as a guardian and verifies the email.
2. The guardian adds a child, gives consent, optionally sets the school grade, and hands the device to the child.
3. The child takes a short placement (or starts from the grade), then plays missions. A wrong answer shows what was chosen, a clue and a simpler retry. A finished lesson gives a short celebration.
4. To leave the child area, a parent gate must be passed. The guardian then sees insights, weekly activity and the monthly report.
5. Staff sign in to a separate admin area with a role.

## Feature Catalog

### Public site (26 screens)
- **Landing page** with a first screen of three plain facts and a skip control for the hero animation. Value: fast first impression, motion optional.
- **Information pages:** how it works, learn, worlds, characters, parents, safety, projects, voice, help, FAQ, plans, privacy, terms, cookies. Value: visitors and guardians understand the product and its safety before signing up.
- **Four public world pages** (English, Coding, AI, Creativity). Value: a visitor sees each world without a learner menu.
- **Account screens:** sign-in, sign-up, email verification, forgot password, reset password, session expired, unauthorized. Value: complete account life cycle with human error messages in both languages.

### Learner area (75 screens)
- **Onboarding** (several steps with saved preferences) and **placement** with a result screen. Value: the child starts at the right level.
- **Home, learn, worlds and world pages, domain, skill and objective pages.** Value: a clear path through the curriculum.
- **Missions and practice.** 38 missions, each with an objective, a short lesson, an example, a challenge and questions with clues and explanations, in Arabic and English. A mission runs as a saved session that can be resumed; practice runs as separate saved sessions. Value: every step is explained in the child's language.
- **Wrong-answer help.** Shows what the child chose, gives a clue and offers a simpler practice retry. Value: mistakes teach instead of discourage.
- **Progress, mastery and evidence screens**, with a detail page for each saved attempt. Value: visible proof of learning.
- **English lab:** a hub and eleven skill pages (vocabulary, grammar, reading, listening, speaking, pronunciation, writing, conversation, dictation, shadowing, stories), most with three levels, and a session page. Value: structured language practice. Speaking and pronunciation have no voice scoring.
- **Coding world:** hub, lessons, a robot lab with a limited command simulator, three graded challenges, and project pages. Value: sequence, repetition and testing, hands on.
- **AI literacy world:** hub, prompt lab, hallucination challenge, bias detective, privacy mission, ethics, evaluation and human oversight. Value: children learn to question and verify. No live AI model is connected.
- **Thinking world:** hub, critical thinking, problem solving, computational thinking, and challenge pages.
- **Creativity world:** hub, create, private gallery and item pages.
- **Stories and simulations:** branching stories and graded simulations with choices, effects, comprehension questions and reflection, three of each.
- **Age challenges** by age band.
- **Projects and portfolio:** new project, project page with research and reflection stages, edit page, portfolio and portfolio project pages. Children keep drafts, notes and milestones and can request a showcase. Value: applies learning to a real task.
- **Companions:** 15 characters, a saved choice per child, a guided conversation page with history, and a reaction when a lesson ends. Value: warmth and motivation.
- **Rewards:** daily goals, streak, streak freezes, a coin wallet and three cosmetics, achievements, a private personal-best page (public ranking is disabled). Value: habit building without public pressure.
- **Search, notifications and settings** for the child.

### Guardian area (12 screens)
- **Dashboard** with children, family summary and consent status.
- **Account and consent.** Registration, email verification, password reset and change (other sessions are signed out), versioned consent attestation and withdrawal. Value: legal and trust basics.
- **Child profiles** with optional school grade (1 to 10) and age year (7 to 15).
- **Child pages:** overview, progress by world (mastery and attempts), evidence with answers and explanations, private projects, activity timeline, safety controls (companions, voice, live-AI permission, daily and weekly minutes, bedtime), settings.
- **Goals and recommendations** with a visible reason for each suggestion.
- **Insights** (weekly activity, subject balance, hint use, a next step in plain words) and a **monthly report** per child with the change from the previous month.
- **Data export and deletion** per child, covering every table that holds child data, plus audit events about the child.
- **Parent gate** that every sign-out path of the child goes through, with a focus trap and a Cancel path.

### Safety and moderation (5 screens)
- **Chat privacy filter** that blocks names, schools, addresses, phone numbers (including Arabic-Indic digits), links and contact cues, and answers with one calm line in the child's language.
- **Moderator desk:** queue, reports list with search, status filter and CSV export of the shown rows, case page with a required reason for each decision, and a decision audit view.
- **Reports** raised from the child area feed the queue.

### Admin area (46 screens)
- **Kids-only admin menu** with an address for each tab (Overview, Guardians, Safety, Content, Settings, Audit).
- **Overview** numbers with a definition, period and update time on real data (activity, returning learners, retention cohorts with a minimum group size).
- **Guardian approval** of pending guardians.
- **Staff roles:** five roles, a deny-by-default guard for narrow roles, and a role-write route only for the top role, audited, with a rule that the last top-role holder cannot be removed.
- **Audit log** including staff reads of child reports and insights, filterable.
- **Content studio:** worlds, missions and curriculum views from real data, curriculum drafts, catalog.
- **Operations and insights:** experiment drafts, feature flags (the voice playback flag is the one writable flag), integrations view, agents view, difficulty and misconception views, intervention candidates, project counts.
- **Admin AI contract file** that describes the admin actions an AI assistant may use. Live AI is off.

### Shared experience
- **Official logo** on every page, per-world colours with contrast-checked text, shared motion tokens, motion that turns off under reduced-motion settings.
- **Self-hosted fonts.** No requests to font providers.
- **Language and direction toggle** (Arabic right-to-left, English left-to-right), light and dark theme, correct direction in chat bubbles and options.

## Development Journey

| Phase | What it delivered |
|---|---|
| Foundation | The first full front-end baseline was imported and audited end to end. A git baseline, a versioned SQLite migration framework, an access model shared by navigation and sign-in, and the first API with sessions, roles, learners, attempts, projects and reports were in place. |
| Core Product | Provider modules for email, guarded live AI and signed payment webhooks; guardian insights; hint tracking; companion choice; time limits; the gamification layer; a Docker setup with security headers; a restore tool; abuse and concurrency tests. |
| Expansion | The five worlds with their hubs and labs (English, coding, AI, thinking, creativity), stories and simulations, age challenges, child chat privacy filter and test set, child data map, self-hosted fonts, logo and motion kit, parent gate, celebration, monthly report, school grade, grade-based progression, wrong-answer retry, resume, per-world colours, landing first screen. |
| Hardening | Lint gate with accessibility rules, secret scan, export completeness, audit of staff reads, deploy fix (the image copies a needed file, automatic rollback on a failed start), judge follow-ups on each change. |
| Production | One-command deploy with backup, hourly backup timer, readiness check, staff roles, kids-only admin menu, and a verified live release. |

## Enhancements & Changes

**UX**
- Logo on every page; shared motion tokens; entrance motion with a reduced-motion switch.
- Landing first screen with three facts and a skip control.
- Per-world colours with a contrast test; dark-theme fixes.
- Celebration after a lesson; companion reaction; retry help; resume; parent-gate focus handling.
- Arabic and English text direction fixes in chat bubbles and options.
- Full-width sign-in with human error messages.

**Performance**
- Font files are local; gzip is on; static assets carry long-lived cache headers.
- A performance baseline document and a load-test script exist.
- Overview queries filter by period in SQL.

**Security**
- Parent gate; the server refuses a child logout; the gate ends the child session on all devices.
- Privacy filter with a labelled test set including hard negatives.
- Staff-read audit with a repeat-check index and a fixed retention sweep.
- Deny-by-default guard for narrow staff roles; role writes re-check the caller inside one transaction.

**Data**
- 7 versioned migrations; the latest adds staff roles in a separate additive table.
- Guardian export covers 11 previously missing child tables.
- Optional school grade per child.

**Integrations**
- Email through three delivery modes with retry; signed payment webhook; guarded live AI (off).

**Ops**
- Deploy script with backup, health check and automatic rollback to the last good release.
- A test that fails if a source file the API imports is not copied into the API image.
- Hourly backup timer; restore tool; JSON logs with rotation.

## Architecture

The browser loads a React single-page app from a static web container. The same container proxies API calls to the API container. The API talks to an embedded SQLite database stored on a persistent volume. Optional providers (email, AI, payments) are called from the API only. The front end finds the API by asking its health route; with no API it can run as a local demo only where that is allowed.

```mermaid
flowchart LR
  B[Browser: React app] --> P[Host reverse proxy, TLS]
  P --> W[Web container: static files and proxy]
  W --> A[API container: Node.js]
  A --> D[(SQLite on a persistent volume)]
  A -. optional .-> E[Email provider]
  A -. off .-> L[Live AI provider]
  Y[Payment provider] -. off, signed webhook .-> A
  T[Hourly backup timer] --> A
  T --> K[(Backup files)]
```

## Backend

**Modules** (files under `server`):

| Module | Job |
|---|---|
| API entry | The HTTP server, all routes, sessions, rate limits, guards, the hourly cleanup job and graceful shutdown |
| Config | Reads settings and refuses unsafe production settings at start |
| Database | Opens SQLite and creates the base schema |
| Migrations | Versioned, additive migrations with a ledger table |
| Analytics | Overview numbers and retention cohorts |
| Insights engine | Learning signals: engagement, cognitive load, practice mix, next activity, growth |
| Monthly report engine | Per-child monthly summary |
| Email provider | Three delivery modes, retry with back-off |
| AI provider | Two provider options, guardian opt-in, daily limit per child, cancel on revocation (off) |
| Payments provider | Signed webhook check and event rules (off) |
| Backup and restore | Online verified backup and a restore tool |

**API route groups** (88 route handlers):

| Group | Handlers | Examples |
|---|---|---|
| Health, config, catalog, payment webhook | 5 | liveness, readiness, public config, world and mission catalog |
| Authentication | 10 | register, verify email (validate, confirm, resend), sign-in, forgot and reset password, sign-out, current user |
| Guardian account and consent | 4 | profile, change password, consent, entitlement |
| Guardian children management | 13 | list and create children, family summary, enter child mode, per-child progress, evidence, activity, controls, export and delete |
| Learner session and usage | 7 | controls, return to guardian (parent gate), usage status and heartbeat, companion, preferences, snapshot |
| Learning | 8 | placement, attempts, learning sessions, activities, hints, daily goals |
| Adaptive and rewards | 4 | adaptive signals, gamification, cosmetics, streak freeze |
| Projects and evidence | 10 | project list, browse, portfolio, stages, evidence detail |
| Assistant, conversations, search, notifications, reports | 6 | guided assistant, conversation history, search, in-app notifications, child reports |
| Staff: admin and moderation | 21 | staff roles, moderation queue, reports and audit, overview, guardian approval, curriculum, catalog, agents, insights, operations, experiments, feature flag, drafts, integrations, audit |

The ten groups add up to 88. The guardian children group has 5 routes for the list and family view and 8 per-child routes.

**Business logic.** Time limits (daily, weekly, bedtime in a fixed time zone) pause learning mutations. Consent and email verification gate child creation. Server-side marking of answers and a single finish per session. Adaptive recommendation from attempts, projects, placement and grade. Gamification: experience points, level, coins, streak, freezes, achievements.

**Background jobs.** One hourly cleanup removes expired sessions, resets, verifications and old staff-read audit rows. It logs what it removed.

**Scheduled tasks.** An hourly backup timer on the host takes a verified online copy and keeps a fixed number of local copies.

**Notifications.** Email (verification and password reset, three delivery modes); in-app notifications for the child; the admin inbox is not built. Push notifications and SMS are not built.

**File and media handling.** The API has no file upload route. Static media is the logo, fonts and the front-end build. Child content is text and structured data in the database.

## Technology Stack

| Technology | Why it fits |
|---|---|
| React 18 and Vite 6 | Fast builds and a familiar model for the UI |
| Lucide icons | Small, consistent icon set |
| Self-hosted Tajawal and DM Sans fonts | Arabic and Latin text with no third-party requests |
| Node.js 24 with no runtime npm packages in the API | Smaller attack surface; fewer dependencies to patch |
| Built-in SQLite | One file, easy backup, enough for the current load; runs with no database server |
| Scrypt password hashing, HMAC, timing-safe compares | Standard library primitives |
| Docker Compose and Nginx | Repeatable releases, read-only containers |
| ESLint with accessibility rules | Blocks common accessibility mistakes |
| Headless Chrome checks (no extra dependency) | Real-browser checks of routes, forms and navigation |
| Gitleaks | Secret scan over full history |

Front-end state: a single app state with local persistence for demo mode, hydrated from a server snapshot in server mode. Routing is a small hand-written path matcher with one access rule set shared by the menu and the guards. The only runtime front-end packages are React, React DOM, the icon set and the two font packages.

## Infrastructure & Deployment

- **Hosting model:** one Linux virtual machine on a major cloud provider. A host reverse proxy terminates TLS and forwards to the web container, which is the only published service (on the loopback interface). The API container has no published port.
- **Containers:** two, run by Docker Compose, both read-only with no-new-privileges, restart policy "unless stopped". Data lives on one named volume. Container logs rotate by size.
- **Reverse proxy and TLS:** the host proxy handles TLS and security headers; the web container proxies `/api/` to the API, serves hashed assets with a one-year cache, and sends no-cache for the page shell. Rate limits apply at the proxy and in the API.
- **CI/CD, 3 jobs:**
  - verify: audit of shipped dependencies (blocking), audit of build tooling (reported only), lint, unit and end-to-end tests with entrypoint check and production build, real-browser gates.
  - secrets: full-history secret scan.
  - docker: shell script syntax and a real-image check through the proxy.
  At present the hosted workflow is not running the checks, and they are run locally (see Risks).
- **Deploy:** a single script backs up, checks out an exact commit, builds, starts, waits for readiness, records the release, and rolls back automatically if the start fails. A manual rollback command returns to the previous release. Migrations only add, so older code runs on a newer schema.
- **Environments:** local development and production. A separate staging host is not built.
- **Backups:** an online, verified SQLite backup (integrity check) runs from an hourly timer, keeps a fixed number of local copies, and supports an optional encrypted upload. A restore tool exists with tests. A backup is also taken before every deploy.
- **Monitoring and logging:** liveness and readiness endpoints, JSON request logs with a request id, container health checks. External alerting is not set up.
- **Security scanning:** dependency audit and full-history secret scan on every change.

## Data Model Overview

The database is SQLite with 36 tables plus a migration ledger, and 7 migrations. Main groups:

- **Identity:** users (guardian, moderator, admin), sessions, password resets, email verifications, staff roles.
- **Learners:** learners (children) belong to a guardian; preferences, controls, consents, time limits, daily usage, goals.
- **Learning:** placements, attempts, learning sessions, activities, hint events, wallets, streak freezes, cosmetics.
- **Projects:** projects with notes, milestones and showcase requests.
- **Conversation and safety:** conversations, messages, reports.
- **Content and admin:** curriculum drafts, experiment drafts, feature flags, audit.
- **Billing and delivery (built, not switched on):** subscriptions, payment events, email deliveries, AI usage.

Relationships: a guardian has many learners; a learner has many sessions, attempts, projects and conversations; staff roles point to a user; the audit log records who did what and about whom.

Migrations: 1 baseline marker; 2 provider delivery and usage logs; 3 subscriptions and payment events; 4 hint events; 5 learner grade; 6 audit read index; 7 staff roles.

Caching: no application cache; browser caching of hashed assets only. Storage: one SQLite file on a persistent volume plus local backup files.

## Integrations & Third-party Services

| Integration | Status |
|---|---|
| Email: three modes (generic webhook, two transactional email providers) | Built; works when configured |
| Live AI: two provider options, guardian opt-in per child, daily limit per child, revocation cancels calls in flight | Built, not switched on |
| Payments: signed webhook, subscriptions, entitlements | Built, not switched on |
| Voice playback (browser speech) | Built behind an admin flag |
| Font and icon packages | In use, self-hosted |
| Secret scanning (Gitleaks) in CI | In use |

Authentication is the platform's own (password and cookie session); there is no third-party sign-in. No analytics or advertising service is used. Wiring: browser to proxy to web container to API; the API alone calls providers; the payment provider calls the API through a signed webhook.

## Security & Data Protection

- **Authentication:** passwords hashed with scrypt; sessions in HttpOnly, SameSite Strict cookies; reset and verification tokens stored as hashes; rate limits at the proxy and in the API; the real client address is taken only from the trusted proxy.
- **Roles:** guardian, learner, moderator, admin; five staff roles on top with a deny-by-default guard; role changes only by the top role, audited, never leaving zero top-role holders.
- **Child data:** a data map document, a privacy filter on chat, no third-party font or analytics requests, export and delete covering all child tables, audit of staff reads.
- **Transport and browser:** security headers, a content security policy, strict transport security, origin check on every state-changing call.
- **Startup checks:** the server refuses to start in production with unsafe or missing settings.
- **Secrets:** read from a protected environment file with strict file permissions; checked by a full-history secret scan; never in the repository.
- **Dependencies:** audit of shipped packages blocks the build at high severity; build-tool advisories are reported and do not block.

## Performance & Scalability

- Static assets are served by Nginx with gzip and long cache headers; fonts are local.
- Password hashing is asynchronous so it does not block requests.
- A load-test script and a performance baseline document exist.
- SQLite in one container fits the current scale. It is a single-writer design, so a large increase in concurrent writers would need a move to a client-server database. The migration framework keeps that move manageable.

## Quality & Engineering Practices

- **Tests:** 57 test files under `tests` (53 unit and 4 end-to-end suites) with 246 unit test cases, covering API behaviour, roles, privacy, migrations, backup and restore, parent gate, UI rendering, motion, contrast and deploy packaging.
- **Automated checks:** lint with accessibility rules, secret scan, dependency audit, production build, font check, entrypoint check, real-browser checks for routes, forms and navigation.
- **Review gate:** every change is a pull request. It needs green checks and a review. Anything touching users, admin, money or data needs 3 independent judges (security, engineering and product), and review rounds are recorded in the history as follow-up commits.
- **Small changes:** each change delivers one visible or one safety improvement, with its own tests.

## Scale of the Work

| Measure | Count |
|---|---|
| Commits on main | 166 |
| Merged pull requests | 43 |
| Test files (unit and end-to-end) | 57 |
| Unit test cases | 246 |
| Database migrations | 7 |
| Database tables | 36 |
| API route handlers | 88 |
| React component files | 32 |
| Documented screens | 164 |
| Learning worlds, missions | 5 worlds, 38 missions |

This is a substantial build. It is a full-stack product with a child-safety model, four user areas (learner, guardian, moderator, admin), a migration framework, backup and restore, an automated rollback and a broad test suite. The infrastructure is simple on purpose, which keeps it cheap to run and easy to recover.

## Key Facts at a Glance

| Fact | Value |
|---|---|
| Commits | 166 |
| Merged pull requests | 43 |
| Migrations | 7 |
| Tables | 36 |
| API route handlers | 88 |
| Documented screens | 164 |
| Unit test cases | 246 |
| Test files | 57 |
| CI jobs | 3 |
| Learning worlds | 5 |
| Missions | 38 |
| Companions | 15 |
| Staff roles | 5 |
| Containers | 2 |
| Languages | Arabic and English |

## Current Status

**Production.** The platform is deployed and the latest release was checked: readiness answers "ready" and the staff API refuses unauthenticated calls. Payments and live AI for children are built and not switched on. Several admin tools (second approver, safety desk, content workflow, settings and flags page, inbox, health page) are not built. Most features are merged and deployed, but a full manual walkthrough of every screen on the live site has not been recorded.

## Roadmap

Next steps, in the order of the remaining-work list:

1. **Owner checks.** Walk through the live screens and record the result.
2. **Admin depth.** Second approver and password re-entry for sensitive role changes; richer audit rows; guardian directory; safety desk; content workflow; settings and flags; inbox; health page; command palette; split the large API file.
3. **Pilot gate.** Staff multi-factor sign-in; retention job and consent records; staging host; restore drill; branch protection; monitoring and alert recipient; counsel-approved legal text.
4. **Front end.** Typography, accessibility and age-fit passes; remaining motion and page work; Thinking public page; Back button on every case.
5. **Learning.** Unlock chain, badges, certificates, more missions, block-based coding, a mini game, mastery view, FAQ, grades 11 and 12.
6. **Shared components** across the USAM products.
7. **Decisions awaiting the owner:** plans and payments, live AI for children (provider, data agreement, cost cap, safety sign-off), active agents and learning tracks, live classes and wider scope.

## Technical Risks & Debt

- **Single database file, single writer.** Fine for now. It limits growth and makes one host a single point of failure.
- **One large API file.** The API entry file holds all 88 route handlers. Splitting it is planned.
- **No staging environment** and no external alerting yet.
- **CI is run locally** because the hosted workflow service is not running the checks. Checks pass locally, but this depends on discipline.
- **Staff multi-factor sign-in is not built.** Staff rely on a strong password and role limits.
- **Live checks are partial.** Only a few routes were proven live; the rest rely on tests and review.
- **The screen count is an audit list.** Some of the 164 routes are marked partial in the route matrix, and route-specific visual checks are not recorded.
- **Some follow-up items from judges are queued** without a pull request (extra tests, empty-time label, index and retention follow-ups).
- **Content is authored in code files,** which makes bulk editing by non-engineers hard until the content workflow exists.
