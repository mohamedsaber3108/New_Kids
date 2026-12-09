# Agency — reviewer agents (agency-agents, MIT)

**What it is:** github.com/msitarzewski/agency-agents, 283 agent personas (MIT, © AgentLand Contributors). Installed on the owner's machine in `M:\Kids _New\.claude\agents\` (all 283, project-scoped) and the full repo in `M:\Kids _New\tools\agency-agents\`. The 25 personas this kit uses are copied in `12_AGENCY/agents/` with the licence.

## How the kit uses them
1. **Code review of every task.** Each task card lists 3–5 reviewer agents (`12_EXECUTION/tasks/T###.md`). In `code-review-task`, Kiro loads each persona and writes a PASS / NEEDS WORK verdict with file:line findings in the evidence file. `testing-reality-checker` is always last and defaults to NEEDS WORK. The checker fails a task if a listed reviewer has no verdict.
2. **The v4 kit review itself** was done with these agents (results: `02_RESEARCH/04_agency_review_v4.md`).
3. **In the product (optional, after launch):** the content factory roles already mirror these personas: C3 Reviewer ↔ model-qa, C4 Critic ↔ reality-checker, C6 Guardian ↔ data-privacy-officer + narrative-designer (character voice). Persona text may be added to the fixed prompt prefix of those roles only after the role's qualification exam passes again (amendment B7).

## Reviewer roster by phase
| Phase | Agents |
|---|---|
| 1 Foundation | engineering-software-architect, engineering-code-reviewer, testing-reality-checker |
| 2 Engines | engineering-backend-architect, academic-psychologist, testing-reality-checker |
| 3 Admin base / vault | security-architect, security-secrets-credential-engineer, engineering-code-reviewer, testing-reality-checker |
| 4 Factory | engineering-ai-engineer, specialized-model-qa, engineering-multi-agent-systems-architect, testing-reality-checker |
| 5 Control center | design-ux-architect, engineering-payments-billing-engineer, testing-accessibility-auditor, testing-reality-checker |
| 6 Safety | data-privacy-officer, security-appsec-engineer, testing-reality-checker |
| 7 Domains | game-designer, level-designer, design-ui-designer, testing-accessibility-auditor, testing-reality-checker |
| 8 Voice & identity | narrative-designer, game-audio-engineer, design-whimsy-injector, testing-reality-checker |
| 9 Self-start & parents | design-ux-researcher, product-behavioral-nudge-engine, data-privacy-officer, testing-reality-checker |
| 10 Launch | testing-performance-benchmarker, engineering-sre, testing-reality-checker |

## Using them in Kiro
Kiro has no `.claude/agents` loader: the code-review-task skill tells Kiro to read the persona file and answer as that reviewer. In Claude Code they are native sub-agents (`.claude/agents/*.md`).
