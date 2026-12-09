# Design tools for coding agents: evaluation and adoption decision

> Date checked: 2026-12-09. Licences, stars and commit SHAs were read from the GitHub API and the npm registry on that date. Install commands were read from each project's own README or install script.
> Rule of precedence: `10_GUARDRAILS/v4_amendments.md` > `09_DATA/design_tokens.json` + `layout_archetypes.json` > `13_DOCS/ui/ui_quality_gate.md` > any third-party skill. **A skill can never override a token, an archetype or an amendment.** If a skill's advice disagrees with a token (font, colour, radius, motion duration), the token wins and the agent leaves the code alone.
> Amendment F7 applies to all of these tools. References are for inspiration only. No task copies a third-party product's page, layout, asset, illustration, name or screenshot.

## 1. What the owner sent, verified

| # | Tool | What it really is | Licence | Cost | Account / key | Data that leaves the server | How an agent gets it | What it would add to USAM Kids |
|---|---|---|---|---|---|---|---|---|
| 1 | **ThinkUI** (thinkui.xyz) | A hosted MCP server that returns reference screenshots, components, icons, fonts and design systems from about 277 live products. No skill file. | Hosted service. Components and icons are MIT. Screenshots are mixed: 428 of 1,565 are permissive and the rest are "study only, do not ship". | Free tier is 12 calls. Starter is $7.99 a month, Lifetime $152. There is a 3-day trial. | **Yes**: you need a bearer key from an account. | Every design question the agent asks, plus the key. The site says code and files are not sent. | A remote MCP entry `{"url":"https://thinkui.xyz/mcp","headers":{"Authorization":"Bearer <KEY>"}}` | A catalogue of adult SaaS screens. Most of it cannot be shipped, it does not cover kids or Arabic RTL, and it pushes toward copying other products (F7). |
| 2 | **Uizze "Anti UI Slop"** (uizze.com) | Two separate things. (a) A **free skill** `anti-ui-slop`: a design-contract and finish-gate process, source in `github.com/uizze/uizze/skills/anti-ui-slop`. (b) A **paid MCP** at `https://uizze.com/mcp` that searches 800,000+ captured screens. | The skill and repo are **MIT** (`SKILL.md` declares MIT, and the GitHub API reports MIT for `uizze/uizze`). Screenshot rights are not stated. | The skill is free. The MCP needs the paid dashboard ("Get Full Access", lifetime plan). | The skill needs no account. The MCP needs a bearer token or OAuth. | Skill: none by itself, but it tells the agent to fetch uizze.com pages. MCP: search queries. | `npx skills add https://uizze.com --skill anti-ui-slop -y` | The process is useful: a product lens, a design contract, required states and a hard PASS/HOLD gate. It is already folded into `ui_quality_gate.md` (UQ-00 contract, UQ-40 finish gate). The screen catalogue is mostly third-party products (F7). |
| 3 | **Taste Skill** (`github.com/Leonxlnx/taste-skill`, about 127k stars) | Anti-slop frontend skills (`SKILL.md` and assets) with three 1–10 dials for variance, motion and density. Also brutalist and Stitch variants and a desktop app. | **MIT** | Free | None | None (static files) | `npx skills add https://github.com/Leonxlnx/taste-skill` | Strong opinions on layout, type and motion, aimed at "premium" adult marketing sites. It brings its own fonts, backgrounds and component labs, which **conflict with our tokens** (Baloo, the cream palette, 64/56/48/44 px targets). Low fit for kids aged 7–15. |
| 4 | **Emil Kowalski skills** (`github.com/emilkowalski/skills`, about 64k stars) | About 25 skills: `emil-design-eng` (core, mostly animation), `review-animations`, `animate`, `fix-layout-shift` (with `scripts/shifts.cjs`), `animation-performance`, `remove-animations`, `break-ui` and others. | **MIT** | Free | None (the README newsletter is optional) | None | `npx skills@latest add emilkowalski/skills`, or the Claude Code plugin `/plugin marketplace add emilkowalski/skills` | The best motion rules available: ease-out for enter, interruptible animations, transform and opacity only, no layout shift, reduced motion. These map directly onto our `motion` tokens and the celebration and feedback states. |
| 5 | **Vercel Web Interface Guidelines** (`github.com/vercel-labs/web-interface-guidelines`) | A framework-agnostic checklist covering interactions, focus, forms, hit targets, loading, URL state, typography, performance and copy. It ships a `command.md` review command and an `install.sh`. | **MIT** | Free | None | None (one `curl` from raw.githubusercontent.com) | `curl -fsSL https://vercel.com/design/guidelines/install \| bash`, or copy `command.md` | The most objective and testable rule set. It is the backbone of the UQ gate: keyboard, focus-visible, 44 px mobile targets, 16 px inputs, no blocked zoom, links for navigation, loading states, `aria-live`. |
| 6 | **Impeccable** (impeccable.style, `github.com/pbakaus/impeccable`, about 124k stars) | A design skill with 23 commands (`critique`, `audit`, `polish`, `typeset`, `layout`, `harden`, …) plus a **deterministic CLI detector** with 62 rules, no LLM and no key. It also offers SARIF and GitHub annotations, an optional edit hook and a Chrome extension. A paid "Pro" tier opens 2026-12-10 at $20 a month. | **Apache-2.0** (repo and npm package `impeccable@4.13.2`) | Free (skill, CLI, hook, detector). Pro is optional. | None for the free tier | **Telemetry is on by default**: it fetches catalogue "visual directions" and records the pick anonymously, plus a daily update check. Turn it off with `npx impeccable telemetry off`, `DO_NOT_TRACK=1`, or `"telemetry": false` in `.impeccable/config.json`. | `npx impeccable install --providers=kiro --scope=project`, or copy `.kiro/skills/impeccable/` from the repo (Kiro is a supported target). CLI: `npx impeccable detect src/` and `npx impeccable detect http://localhost:4173`. | A **CI-able slop detector**: cramped padding, skipped headings, low contrast, tiny text, overused fonts. It runs on source and on rendered pages and exits with code 2 on findings. Its "new design" catalogue directions must stay off (telemetry off also skips them), because we already have a brand. |
| 7 | **Make Interfaces Feel Better** (`github.com/jakubkrehel/make-interfaces-feel-better`, about 4.6k stars) | One skill, `SKILL.md`, with `typography.md`, `surfaces.md`, `animations.md`, `icons.md` and `performance.md`. It covers optical alignment, concentric radius, hit areas, tabular numbers, shadows and hover states. | **MIT** | Free | None | None | `npx skills add jakubkrehel/make-interfaces-feel-better` | Small polish rules that fit our tokens: concentric radius from `radius_px`, hit-area expansion, `tabular-nums` for scores and progress, and icon optical size. Copy the whole folder: `SKILL.md` links the sub-files. |

Sources: [ThinkUI](https://thinkui.xyz), [Uizze MCP](https://uizze.com/mcp), [Uizze AI UI Slop guide](https://uizze.com/ai-ui-slop), [uizze/uizze](https://github.com/uizze/uizze), [anti-ui-slop SKILL.md (awesome-copilot mirror)](https://raw.githubusercontent.com/github/awesome-copilot/main/skills/anti-ui-slop/SKILL.md), [Taste Skill](https://github.com/Leonxlnx/taste-skill), [Emil skills](https://github.com/emilkowalski/skills), [Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines), [Impeccable](https://github.com/pbakaus/impeccable), [Impeccable Pro](https://impeccable.style/pro), [Make Interfaces Feel Better](https://github.com/jakubkrehel/make-interfaces-feel-better), [skills CLI agent table (Kiro CLI → `.kiro/skills/`)](https://github.com/vercel-labs/skills/blob/main/docs/agents.md).

## 2. Decision

| Tool | Decision | Why |
|---|---|---|
| Vercel Web Interface Guidelines | **ADOPT** (skill + source of gate rules) | MIT, no account, no network at run time, objective and testable. |
| Impeccable | **ADOPT: CLI detector in CI, and the skill with telemetry OFF.** Never use its "new design / visual directions" flow. | Apache-2.0. The deterministic detector gives Kiro a machine gate (exit code 2). Telemetry and catalogue fetches are disabled so nothing leaves the EC2 box. |
| Emil Kowalski skills | **ADOPT a subset only**: `emil-design-eng`, `review-animations`, `fix-layout-shift`, `animation-performance`. | MIT. These are the motion rules behind UQ-30 to UQ-33. The other skills (prototype, pick-ui-library, apple-design) would invite redesigns. |
| Make Interfaces Feel Better | **ADOPT** | MIT, small, polish-only, and it does not fight the tokens. |
| Uizze anti-ui-slop skill | **DO NOT INSTALL. Its process is already encoded** as UQ-00 (design contract) and UQ-40 (finish gate). | MIT and free, but it tells the agent to fetch screens of other products, which conflicts with F7 and adds network calls. Our gate has the same contract and PASS/HOLD structure without the catalogue. |
| Uizze MCP | **REJECT** | Paid, needs a token, and its value is third-party screenshots (F7). |
| ThinkUI MCP | **REJECT** | Needs an account key, is paid past 12 calls, most screenshots are "do not ship", and it sends queries to a third party (F7). |
| Taste Skill | **REJECT as an installed skill.** Three of its rules are restated in the gate: no generic gradient hero, no equal-weight card grids, real states. | MIT, but its aesthetic defaults (fonts, backgrounds, density dials) would override our kid brand tokens. Auto-loading it risks the agent "upgrading" the brand. |

**Net result:** four skills installed into `.kiro/skills/` and pinned by commit SHA, one CLI (`impeccable` pinned to 4.13.2) in CI, and **no MCP servers**. All are free, open-licence and account-free. No telemetry: `DO_NOT_TRACK=1` and `DISABLE_TELEMETRY=1` are set for every run.

## 3. Install for Kiro on the EC2 server (Linux)

Kiro CLI loads skills from `.kiro/skills/<name>/SKILL.md` (project) and `~/.kiro/skills/` (user) with no extra config. A custom agent needs `"resources": ["skill://.kiro/skills/**/SKILL.md"]` in `.kiro/agents/<agent>.json`. We install **into the project** so the skills are reviewed in a PR and pinned.

Do this in one dedicated PR, branch `kit/ui-tools`, before UI-01.

```bash
# 0. From the app repo root on the EC2 box. Nothing below needs an account or a key.
set -euo pipefail
export DO_NOT_TRACK=1 DISABLE_TELEMETRY=1        # skills CLI + impeccable telemetry off
mkdir -p .kiro/skills vendor-tmp && cd vendor-tmp

fetch() {  # repo sha  -> shallow checkout at an exact commit
  git init -q "$(basename "$1")" && git -C "$(basename "$1")" remote add origin "https://github.com/$1.git"
  git -C "$(basename "$1")" fetch -q --depth 1 origin "$2" && git -C "$(basename "$1")" checkout -q FETCH_HEAD
}
fetch vercel-labs/web-interface-guidelines   434b7f91364665f2f733b310ec54809bf8f37937
fetch emilkowalski/skills                    1251a9da920a3bb161f5210fa812c0d5e3405712
fetch jakubkrehel/make-interfaces-feel-better 7e2fab591128e6d41fa03e04f4a4926136c0b3cf
fetch pbakaus/impeccable                     446a8aa66ce04ca9cfc5290c8b6352507cb57942

# 1. Vercel guidelines: command.md becomes a skill
mkdir -p ../.kiro/skills/web-interface-guidelines
{ printf -- '---\nname: web-interface-guidelines\ndescription: Review UI code against the Vercel Web Interface Guidelines. Use after every UI change. USAM tokens and kit amendments win on any conflict.\n---\n\n'; \
  awk '/^---$/ && n<2 {n++; next} n>=2' web-interface-guidelines/command.md; }   # drops command.md front matter > ../.kiro/skills/web-interface-guidelines/SKILL.md
cp web-interface-guidelines/LICENSE ../.kiro/skills/web-interface-guidelines/LICENSE

# 2. Emil Kowalski: subset only
for s in emil-design-eng review-animations fix-layout-shift animation-performance; do
  cp -r "skills/skills/$s" ../.kiro/skills/      # checkout folder "skills" + repo folder "skills"
done
cp skills/LICENSE ../.kiro/skills/emil-design-eng/LICENSE

# 3. Make Interfaces Feel Better: whole folder (SKILL.md links sibling files)
cp -r make-interfaces-feel-better/skills/make-interfaces-feel-better ../.kiro/skills/
cp make-interfaces-feel-better/LICENSE ../.kiro/skills/make-interfaces-feel-better/LICENSE

# 4. Impeccable: the Kiro build of the skill, telemetry off for the project
cp -r impeccable/.kiro/skills/impeccable ../.kiro/skills/
cp impeccable/LICENSE ../.kiro/skills/impeccable/LICENSE
cd .. && rm -rf vendor-tmp
mkdir -p .impeccable && printf '{ "telemetry": false }\n' > .impeccable/config.json

# 5. The detector as a pinned dev dependency (no global install)
npm i -D --save-exact impeccable@4.13.2
npx impeccable ignores add-value overused-font "Baloo Bhaijaan 2" --reason "Brand font (design_tokens.json)"
npx impeccable ignores add-value overused-font "Baloo 2" --reason "Brand font (design_tokens.json)"

# 6. Record provenance
cat > .kiro/skills/THIRD_PARTY.md <<'EOF'
| skill | source | commit | licence |
|---|---|---|---|
| web-interface-guidelines | vercel-labs/web-interface-guidelines | 434b7f9 | MIT |
| emil-design-eng, review-animations, fix-layout-shift, animation-performance | emilkowalski/skills | 1251a9d | MIT |
| make-interfaces-feel-better | jakubkrehel/make-interfaces-feel-better | 7e2fab5 | MIT |
| impeccable | pbakaus/impeccable | 446a8aa | Apache-2.0 |
Precedence: kit/10_GUARDRAILS/v4_amendments.md > kit/09_DATA/design_tokens.json > kit/13_DOCS/ui/ui_quality_gate.md > these skills.
EOF
```

The Emil repo layout is `skills/<name>/SKILL.md`. After `fetch`, the checkout folder is named `skills`, so the path is `skills/skills/<name>`.

**Verify the install (acceptance for the tools PR):**
```bash
ls .kiro/skills/*/SKILL.md | wc -l            # expect 7: web-interface-guidelines, emil-design-eng, review-animations, fix-layout-shift, animation-performance, make-interfaces-feel-better, impeccable
grep -L '^name:' .kiro/skills/*/SKILL.md      # expect no output (every skill has front matter)
cat .impeccable/config.json                   # { "telemetry": false }
npx impeccable detect --list-rules | head     # runs offline, no key
npx impeccable detect --json src/ > /tmp/imp.json; echo "exit=$?"   # 0 clean, 2 findings, 1 = scan failure (must not happen)
```

**CI step** (append to `.github/workflows/ci.yml` in the tools PR):
```yaml
  ui-detector:
    runs-on: ubuntu-latest
    env: { DO_NOT_TRACK: "1", DISABLE_TELEMETRY: "1" }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: npm ci
      - run: npx impeccable detect --github src/ || test $? -eq 2   # annotate; UQ gate decides pass/fail
      - run: npx impeccable detect --json src/ > impeccable.json || test $? -eq 2
      - run: node scripts/ui-gate/impeccable-budget.mjs impeccable.json   # fails if findings > baseline (see UQ-41)
```

**Do not** run `npx impeccable install` with its hook on the EC2 box. Hooks run outside model approval and download an engine binary on the first edit. The skill folder and the pinned CLI are enough.

**Do not** add any `mcpServers` entry to `.kiro/settings/mcp.json` for design references.

## 4. How Kiro uses them in a UI task

1. **Plan:** write the design contract (UQ-00) from `13_DOCS/ui/page_patterns.md`. No skill is consulted for look and feel, only the tokens and the patterns.
2. **Implement:** tokens only. Skills may be consulted for *how* (focus rings, easing, hit areas), never for *what* (colours, fonts, layout).
3. **Review:** run `web-interface-guidelines` on changed files, `review-animations` if motion changed, `npx impeccable detect`, then the automated gate `npm run ui:gate` (see `ui_quality_gate.md` §3), then the manual finish gate UQ-40.
4. **Conflict rule:** if a skill recommends something a token or amendment forbids (for example, red for an error), ignore the skill, cite the token in the evidence file, and move on.
