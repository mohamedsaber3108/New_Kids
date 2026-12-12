# Decisions taken on 2026-12-12 (default taken, owner may change)

The owner asked for every needed decision to be taken so work can continue without waiting. Each line follows the kit's own recommendation in `kit/10_GUARDRAILS/decisions_needed.md` where there is one. Any line can be changed later by the owner; the second column says what changing it costs.

| Decision | Taken | Why | Cost of changing it later |
|---|---|---|---|
| D-UI-1 brand look | Keep the live green and cream look and the Tajawal font. The kit tokens are updated to that look in a `kit/update-*` PR when UI-02 starts. | The kit says the gate works either way, and the site is live: no surprise for families. | A token PR and a visual pass (UI-02). |
| D-UI-2 show 7 worlds | Show only worlds with at least one published mission. Math, entrepreneurship and life stay out of `src/data.js` until a mission is published for them. | The kit's recommendation. Three empty worlds would confuse children. | One UI task adds a world to `src/data.js`. |
| D-UI-3 dark theme | Remove the toggle when UI-24 runs, until dark tokens exist. | The kit's recommendation. | Add dark tokens through a `kit/update-*` PR. |
| D-UI-4 child sign-in | Keep the current sign-in unchanged until UI-06 shows a concrete proposal. | No option is named in the kit; changing how children sign in is a safety matter, so nothing moves by default. | None yet. |
| D-UI-5 character art | The 3D pipeline of amendment G9; until art exists, a monogram in the world colour. | The kit's recommendation. | Art is produced later. |
| D36 GPU bursts for voice | **Not approved.** It spends money; the owner decides. | Spending rule. | The voice tasks (T033, T034) will wait on it and be marked `blocked: D36`. |
| D38 Byte stays a robot | Yes. | The kit's recommendation. | Small. |
| D39 headscarf choice | Keep the default for Tala and Nour and let the child choose in customization. | The kit's recommendation. | Small. |
| D40 art budget | Pilot with Azouz and Luma first. | The kit's recommendation. | None. |
| D41 nicknames | As designed (free text for 11 to 15 with a parent switch, closed suggestions below). | The kit's recommendation. | Small. |
| D42 wheelchair companion | **Not decided.** It is the owner's call; no character is added until the owner answers. | Representation choice. | None until answered. |
| Deploy shape | In place, with an EBS snapshot first and automatic rollback (the owner approved this on 2026-12-10). No blue/green: one SQLite file. | One SQLite database cannot have two writers. | A move to Postgres first. |
| Feature flags | Every new flag ships OFF (`EXPERIENCE_BANDS`). The owner turns one on after looking at the site. | Kit rule: flag OFF equals old behaviour. | None. |
| Skill and level data | The kit's `skills.json` and matrix are the source; content links are approximate until real content exists (T018 on). | See plans T003 and T004. | A remap per task. |
