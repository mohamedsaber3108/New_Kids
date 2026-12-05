# USAM Kids: Technical Report

## Executive Summary

USAM Kids is a bilingual (Arabic and English) learning platform for children, with strong controls for their guardians. A child learns through short missions in five learning worlds. A guardian sees progress, sets limits and gives or withdraws consent. Staff review content and keep the platform safe.

The product is built and running in production. It has a React front end, a small Node.js API with an embedded SQLite database, and two containers behind a reverse proxy on a Linux virtual machine. Releases go out with one script that takes a backup first, health-checks the new version, and rolls back by itself if the start fails.

What stands out:

- Child safety is built into the design: a parent gate before a child can reach guardian pages, a chat privacy filter, guardian consent, time limits, an audit trail for staff reads of child data, and a guardian data export.
- Arabic and right-to-left layout are first-class, not an add-on.
- Payments, live AI replies and voice playback are built behind switches and are **not switched on**. This report says so wherever they appear.
- Quality gates are strict: lint with accessibility rules, a secret scan over the full history, 246 unit test cases, 4 end-to-end suites and real-browser checks.

The production site was checked after the latest release: the readiness endpoint answers "ready" and the staff API refuses unauthenticated calls. Many individual screens are merged and deployed but still wait for a manual browser check by the owner (see Current Status).

## Product Overview

**Problem.** Parents of school-age children in Arabic-speaking homes find few learning products that are native Arabic, safe for children, and honest with guardians about what the child did. Many products collect child data freely, show unfiltered chat, or offer no real control over time and content.

**Solution.** USAM Kids gives each child a guided path of short missions across five worlds. It keeps the guardian in charge: the guardian creates child profiles, sets limits, decides about optional features, reads reports, and can export or delete the child's data.

**Target users.**

| User | What they do |
|---|---|
| Child (learner) | Plays missions, answers questions, uses hints, builds small projects, talks to a companion character |
| Guardian | Registers, adds children, sets goals, time limits and consent, reads insights and a monthly report |
| Moderator / safety staff | Reviews reports and the moderation queue |
| Admin staff | Reads platform numbers, manages content drafts, experiments, flags and staff roles |
| Visitor | Reads the public pages and the worlds before signing up |

**Main journeys.**

1. A visitor reads the landing page and the world pages, then registers as a guardian and verifies the email.
2. The guardian adds a child, gives consent, optionally sets the school grade, and hands the device to the child.
3. The child takes a short placement (or starts from the grade), then plays missions. A wrong answer shows what was chosen, a clue and a simpler retry. A finished lesson gives a short celebration.
4. To leave the child area, a parent gate must be passed. The guardian then sees insights, weekly activity and the monthly report.
5. Staff sign in to a separate admin area with a role.

## Feature Catalog

### Learning
- **Five learning worlds** (English, Coding, AI Literacy, Creativity and Thinking Skills). Value: a broad but structured curriculum.
- **Missions.** 23 base missions plus 15 extended missions, each with an objective, a short lesson, an example, a challenge and questions with clues and explanations, in Arabic and English. Value: every step is explained in the child's language.
- **Placement.** A short check sets the first mission. Without a placement, a grade-based path is used. Value: the child starts at the right level.
- **Wrong-answer help.** Shows what the child chose, gives a clue, and offers a simpler practice retry. Value: mistakes teach instead of discourage.
- **Continue where you stopped.** The world page resumes the unfinished session. Value: less friction.
- **Hints with tracking.** Hint use is recorded and feeds guardian insights. Value: guardians see how independent the child is.
- **Projects.** Children keep project drafts, notes and milestones and can request a showcase. Value: applies learning to a real task.
- **Companions.** 15 companion characters, with a saved choice per child and a reaction when a lesson ends. Value: warmth and motivation.
- **Rewards.** Daily goals, a streak, streak freezes, a wallet and cosmetics. Value: habit building.
- **Adaptive suggestions and a child-safe assistant** (see Integrations for the live-AI status).

### Guardian
- **Account and consent.** Registration, email verification, password reset, password change, consent records. Value: legal and trust basics.
- **Child profiles** with optional school grade.
- **Controls.** Per-child controls, time limits and daily usage minutes. Value: the guardian sets the boundaries.
- **Insights.** Weekly tracked activity, subject balance, hint usage and a next step in plain words.
- **Monthly report** per child with completed missions and the change from the previous month.
- **Family summary** across children.
- **Data export and deletion** per child, covering every table that holds child data, plus audit events about the child. Value: real control over the child's data.
- **Parent gate** that every sign-out path of the child goes through, with a focus trap and a Cancel path.

### Safety and moderation
- **Chat privacy filter** that blocks names, schools, addresses, phone numbers (including Arabic-Indic digits), links and contact cues, and answers with one calm line in the child's language.
- **Reports and moderation queue** with an audit view for moderators.
- **Guardian approval of pending guardians** by admin staff.

### Admin
- **Kids-only admin menu** with an address for each tab (Overview, Guardians, Safety, Content, Settings, Audit).
- **Overview numbers** with a definition, period and update time on real data.
- **Staff roles** (five roles) with a deny-by-default guard for narrow roles and a role-write route only for the top role, with audit and a rule that the last top-role holder cannot be removed.
- **Audit log** including staff reads of child reports and insights, filterable.
- **Content tools:** curriculum drafts, experiment drafts, catalog, agents and integrations views, feature flags, operations view.

### Public site and experience
- **Landing first screen** with three plain facts and a skip control for the hero animation.
- **Public world pages** and a public menu for signed-out visitors, without a learner-menu flash.
- **Official logo** on every page, per-world colours with contrast-checked text, motion that turns off under reduced-motion settings.
- **Self-hosted fonts.** No requests to font providers. Value: privacy and speed.
- **Full-width sign-in** with human error messages in Arabic and English and correct left-to-right fields.

## Development Journey

| Phase | What it delivered |
|---|---|
| Foundation | The v20 baseline was imported, a git baseline and a versioned SQLite migration framework were added, the front end was audited with an end-to-end journey, and navigation and sign-in were rebuilt around one access model. |
| Core Product | Provider modules for email, guarded live AI and signed payment webhooks, guardian insights, hint tracking, companion choice, a Docker setup with security headers, a restore tool, abuse and concurrency tests. |
| Expansion | Child chat privacy filter and test set, child data map, self-hosted fonts, logo and motion kit, CSS motion pass, navigation fixes, parent gate, celebration, monthly report, school grade, grade-based progression, wrong-answer retry, resume, per-world colours, landing first screen. |
| Hardening | Lint gate with accessibility rules, secret scan, export completeness, audit of staff reads, deploy fix (image copies a needed file, automatic rollback on a failed start), judge follow-ups on each change. |
| Production | One-command deploy with backup, hourly backup timer, readiness check, staff roles, kids-only admin menu, and a verified live release. |

## Enhancements & Changes

**UX**
- Logo on every page; shared motion tokens; entrance motion with a reduced-motion switch.
- Landing first screen with three facts and a skip control.
- Per-world colours with a contrast test; dark-theme fixes.
- Celebration after a lesson; companion reaction.
- Retry help, resume, parent-gate focus handling.
- Arabic and English text direction fixes in chat bubbles and options.

**Performance**
- Font files are local; gzip is on; a performance baseline document and a load-test script exist.
- Overview queries filter by period in SQL.

**Security**
- Parent gate; server refuses child logout; gate ends the child session on all devices.
- Privacy filter with a labelled test set including hard negatives.
- Staff-read audit with a repeat check index and a fixed retention sweep.
- Deny-by-default guard for narrow staff roles; role writes re-check the caller inside one transaction.

**Data**
- 7 versioned migrations; the latest adds staff roles in a separate additive table.
- Guardian export covers 11 previously missing child tables.
- Optional school grade per child.

**Integrations**
- Email through three delivery modes; signed payment webhook; guarded live AI (off).

**Ops**
- Deploy script with backup, health check and automatic rollback to the last good release.
- A test that fails if a source file the API imports is not copied into the API image.
- Hourly backup timer; restore tool; JSON logs with rotation.

## Architecture

The browser loads a React single-page app from a static web container. The same container proxies API calls to the API container. The API talks to an embedded SQLite database stored on a persistent volume. Optional providers (email, AI, payments) are called from the API only.

```mermaid
flowchart LR
  B[Browser: React app] --> P[Host reverse proxy, TLS]
  P --> W[Web container: static files and proxy]
  W --> A[API container: Node.js]
  A --> D[(SQLite on a persistent volume)]
  A -. optional .-> E[Email provider]
  A -. off .-> L[Live AI provider]
  A -. off .-> Y[Payment provider webhook]
  T[Hourly backup timer] --> A
  T --> K[(Backup files)]
```

Components:

- **Front end:** 31 React component files and several data modules in `src`, built with Vite.
- **API:** one Node.js server (`server/app.mjs`) with 66 distinct API path strings, split into engines (insights, monthly report) and providers (email, AI, payments).
- **Database module, migration runner, backup and restore tools.**
- **Web container:** Nginx with security headers and rate limits.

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
| Headless Chrome checks (CDP, no extra dependency) | Real-browser checks of routes, forms and navigation |
| Gitleaks | Secret scan over full history |

## Infrastructure & Deployment

- **Hosting model:** one Linux virtual machine on a major cloud provider. A host reverse proxy terminates TLS and forwards to the web container, which is the only published service (on the loopback interface). The API container has no published port.
- **Containers:** two, run by Docker Compose, both read-only with no-new-privileges. Data lives on one named volume. Container logs rotate by size.
- **CI:** one workflow with three jobs: verify (dependency audit, lint, unit and end-to-end tests, entrypoint check, production build, font check, real-browser gates), secrets (full-history scan) and docker (script syntax and a real-image check through the proxy). At present the workflow is not run by the hosted service, and checks are run locally (see Risks).
- **Deploy:** a single script backs up, checks out an exact commit, builds, starts, waits for readiness, records the release, and rolls back automatically if the start fails. A manual rollback command returns to the previous release. Migrations only add, so older code runs on a newer schema.
- **Environments:** local development, the production host. A separate staging host is not built.
- **Backups:** an online, verified SQLite backup (integrity check) runs from an hourly timer, keeps a fixed number of local copies, and supports an optional encrypted upload. A restore tool exists with tests. A backup is also taken before every deploy.
- **Monitoring:** liveness and readiness endpoints, JSON request logs, container health checks. External alerting is not set up.

## Data Model Overview

The database has 36 tables (30 in the base schema, 5 added by migrations 2 to 4, and 1 by migration 7), plus a migration ledger. Main groups:

- **Identity:** users (guardian, moderator, admin), sessions, password resets, email verifications, staff roles.
- **Learners:** learners (children) belong to a guardian; preferences, controls, consents, time limits, daily usage, goals.
- **Learning:** placements, attempts, learning sessions, activities, hint events, wallets, streak freezes, cosmetics.
- **Projects:** projects with notes, milestones and showcase requests.
- **Conversation and safety:** conversations, messages, reports.
- **Content and admin:** curriculum drafts, experiment drafts, feature flags, audit.
- **Billing and delivery (built, not switched on):** subscriptions, payment events, email deliveries, AI usage.

Relationships: a guardian has many learners; a learner has many sessions, attempts, projects and conversations; staff roles point to a user; the audit log records who did what and about whom.

## Integrations & Third-party Services

| Integration | Status |
|---|---|
| Email: three modes (generic webhook, one transactional email provider, a second transactional email provider) | Built; works when configured |
| Live AI: two provider options, guardian opt-in per child, daily limit per child, revocation cancels calls in flight | Built, not switched on |
| Payments: signed webhook, entitlements | Built, not switched on |
| Voice playback | Built behind an admin flag |
| Font and icon packages | In use, self-hosted |

No analytics or advertising service is used.

## Security & Data Protection

- **Authentication:** passwords hashed with scrypt; sessions in HttpOnly, SameSite Strict cookies; reset and verification tokens stored as hashes; rate limits at the proxy and in the API; real client address taken only from the trusted proxy.
- **Roles:** guardian, learner, moderator, admin; five staff roles on top of these with a deny-by-default guard; role changes only by the top role, audited, never leaving zero top-role holders.
- **Child data:** a data map document, a privacy filter on chat, no third-party font or analytics requests, export and delete covering all child tables, audit of staff reads.
- **Transport and browser:** security headers, a content security policy, strict transport security.
- **Startup checks:** the server refuses to start in production with unsafe or missing settings.
- **Secrets:** read from a protected environment file with strict file permissions; checked by a full-history secret scan; never in the repository.
- **Dependencies:** audit of shipped packages blocks the build at high severity; build-tool advisories are reported and do not block.

## Performance & Scalability

- Static assets are served by Nginx with gzip; fonts are local.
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
| Commits on main history | 164 |
| Pull request numbers in history | 42 (highest number 43) |
| Lines in source, server, scripts, tests and deploy files | 10,270 |
| Test files (unit and end-to-end) | 57 |
| Unit test cases | 246 |
| Database migrations | 7 |
| Database tables | 36 |
| API path strings | 66 |
| React component files | 31 |
| Learning worlds, missions | 5 worlds, 38 missions |

This is a substantial build. It is a full-stack product with a child-safety model, two user areas (guardian and staff), a migration framework, backup and restore, an automated rollback and a broad test suite. The infrastructure is simple on purpose, which keeps it cheap to run and easy to recover.

## Key Facts at a Glance

| Fact | Value |
|---|---|
| Commits | 164 |
| Pull request numbers | 42 |
| Migrations | 7 |
| Tables | 36 |
| API path strings | 66 |
| Unit test cases | 246 |
| Test files | 57 |
| Learning worlds | 5 |
| Missions | 38 |
| Companions | 15 |
| Staff roles | 5 |
| Containers | 2 |
| Languages | Arabic and English |

## Current Status

**Production.** The platform is deployed and the latest release was checked: readiness answers "ready" and the staff API refuses unauthenticated calls. Payments, live AI for children and several admin tools are not switched on or not built. Most features are merged and deployed, but a full manual walkthrough of every screen on the live site has not been recorded.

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
- **One large API file.** The API entry file holds most routes. Splitting it is planned.
- **No staging environment** and no external alerting yet.
- **CI is run locally** because the hosted workflow service is not running the checks. Checks pass locally, but this depends on discipline.
- **Staff multi-factor sign-in is not built.** Staff rely on a strong password and role limits.
- **Live checks are partial.** Only a few routes were proven live; the rest rely on tests and review.
- **Some follow-up items from judges are queued** without a pull request (extra tests, empty-time label, index and retention follow-ups).
- **Content is authored in code files,** which makes bulk editing by non-engineers hard until the content workflow exists.
