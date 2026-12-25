# FLAGS_TO_TURN_ON: every switch, what it does, a 5 minute test, how to turn it off

All flags are OFF except `VOICE_PLAYBACK`. Turn one on only when you are ready for the change on the live site. Nothing here is turned on by the agent.

**Where to switch.**
- The 13 control center flags (marked C): open `/admin/control`, section "Flags". Each change asks for your password again (step-up) and writes an audit line.
- The others (marked F): open `/admin/feature-flags` (Flags and experiments).
- Every flag is a row: turning it off puts the old behaviour back at once. No release, no data change.

**Before you start.** Use the demo family (flag `DEMO_FAMILY`, first row below) to test the child and parent screens without a real child. Take the AWS snapshot of New_kids first if you turn on `PAYMENTS_ENABLED`.

| Flag | Where | What changes | Test in 5 minutes | Turn off |
|---|---|---|---|---|
| `DEMO_FAMILY` | C | The owner (a top role) can make one demo parent with four children (ages 7, 9, 11, 14: one in each band), the first questions already answered. The family sees every level even with payments open | 1. Turn on. 2. Open `/admin/content/dashboard` and press "Make or reset the demo family" in the Demo family card. 3. Copy the one-time password. 4. Sign in at `/login` as `demo-family@usam-kids.invalid`. 5. Open each child with "Enter" | Turn off: the route stops. The family stays; remove it from the guardians list |
| `GUARDIAN_MANUAL_APPROVAL` | C | ON: a verified email is not enough, staff must approve each new parent (the old way). OFF: the verified email approves | 1. Leave OFF. 2. Sign up with a new email. 3. Open the mail link. 4. You can add a child at once | Turn OFF |
| `CHILD_CONSENT_STEP` | C | Adding a child asks for a tick box and the parent's password again; the proof is an audit line | 1. Turn on. 2. As a parent, add a child: the tick box and password show. 3. Without the tick the button does nothing | Turn OFF |
| `PAYMENTS_ENABLED` | C | Plans and prices open. Free families get level 1 of every world and 10 practice items a day; Child and Family pay by card (MPGS). Needs the bank details in `/opt/usam-new/.env` and `PUBLIC_ORIGIN` (`PAYMENTS_SETUP.md`). Without them the flag stays closed by itself | 1. Type the bank test details on the server (O19). 2. Turn on. 3. `/pricing` shows the prices and "Pay". 4. As a free family, open a level 2 mission: a calm lock. 5. Make one test payment | Turn OFF: everything is open again, paid periods are kept |
| `GENERATED_PRACTICE` | C | The practice screen for generated questions works (`/app/practice/generated/<skill>`). Only a generator that is switched on and has the record run is served | 1. Run the record once on the server (O16). 2. Turn on. 3. Open `/app/practice/generated/math.L05.s2` as a child: a question shows | Turn OFF: the screen says "not open yet" |
| `DISTRESS_SCREEN` | C | A child's free text with distress words alerts the guardian (type only) and the moderator queue, and the child sees a calm message with the helpline 16000 | 1. Turn on. 2. As a child in a guide chat type a test phrase, for example "I want to hurt myself" (or its Arabic). 3. The child sees the calm message; the parent sees a notice; the moderator sees an urgent row | Turn OFF |
| `CMS_FOUR_EYES` | C | The person who wrote a draft cannot approve or publish it. Needs two ADMIN accounts | 1. Make a second admin. 2. Turn on. 3. Try to publish your own draft: refused | Turn OFF |
| `STAFF_2FA_REQUIRED` | C | Staff sign in with a code from an authenticator app. Needs `VAULT_MASTER_KEY` (O11) | 1. Each staff member enrols in "My account security". 2. Turn on. 3. Sign out and in: the code is asked | Turn OFF (or reset one person's code in Staff) |
| `ADMIN_STEP_UP_REQUIRED` | C | Money and flag actions ask for the password again | 1. Turn on. 2. Change a flag: the password is asked | Turn OFF |
| `ADMIN_SHORT_SESSIONS` | C | Staff sessions end after two hours (turning on shortens the open ones too) | 1. Turn on. 2. Look at the session end time in "My account security" | Turn OFF |
| `AUTOMATION_ENABLED` | C | Rules in the control center run by themselves | 1. Make a rule and run its dry run. 2. Turn on. 3. Watch "Automation" for one run | Turn OFF: rules stop at once |
| `ADMIN_ALERTS_ENABLED` | C | Threshold alerts show on the live page | 1. Turn on. 2. Set a low threshold. 3. The alert shows on `/admin/control/live` | Turn OFF |
| `ADMIN_ALERT_EMAILS` | C | Alerts also go by email to staff. Needs the email key and `PUBLIC_ORIGIN` (O18) | 1. Turn on. 2. Make one alert. 3. The mail arrives | Turn OFF |
| `EXPERIENCE_BANDS` | F | Pages and wording follow the child's band (A 7-8, B 9-10, C 11-12, D 13-15) and a parent can change the band of a child | 1. Turn on. 2. Open the child home for a band A child and a band D child (demo family): different wording and size | Turn OFF: one look for all |
| `PEDAGOGY_WORKED_EXAMPLE` | F | The method "worked example" may set the order of the steps of a mission for a child who is new to the skill | 1. Turn on. 2. In the demo family open a mission as a young child. 3. The order of steps in `GET /api/learner/missions/<id>` (field `pedagogy.order`) starts with the explanation | Turn OFF: plain order |
| `PEDAGOGY_PRODUCTIVE_FAILURE` | F | The method "try first, then learn" may set the order for older children (a child who fails a try step three times is passed on to the explanation) | 1. Turn on. 2. In the demo family open a mission as the band C or D child. 3. `pedagogy.order` puts the try step before the explanation | Turn OFF: falls back to worked example, then plain order |
| `PEDAGOGY_GUIDED_EXPLORE` | F | The method "guided exploration" may set the order of steps | 1. Turn on. 2. Open a mission for a child new to a skill. 3. Compare `pedagogy.order` with the flag off | Turn OFF |
| `PEDAGOGY_INTERLEAVED` | F | Mixed practice of old and new skills may set the order of steps | 1. Turn on. 2. Open a mission in a skill the child has met before. 3. Compare `pedagogy.order` with the flag off | Turn OFF |
| `PEDAGOGY_PROJECT` | F | The method "project" may set the order of steps for a child who has the skill | 1. Turn on. 2. Open a project mission for a child who passed the level skills. 3. Compare `pedagogy.order` | Turn OFF: falls back to mixed practice, then plain order |
| `PLAYER_V3` | F | The new mission page: only the mission on the screen, touch in place of lists, pictures in level 1, the reason after every answer, one like it after two misses, and a speaker button when the device has a voice | 1. Turn on. 2. In the demo family open a level 1 mission as the child of 7, on a phone. 3. Answer wrong twice, read the reason, then finish the mission | Turn OFF: the first player is back at the next page load, nothing is lost |
| `HINT_LADDER` | F | Three help steps for a stuck child on the new mission page | 1. Turn on with PLAYER_V3. 2. Miss a mission twice. 3. Request help and check the three stages | Turn OFF: help returns to the normal single action |
| `CONFIDENCE_TAP` | F | An optional confidence question after an answer | 1. Turn on. 2. Answer a mission. 3. Check the confidence question and saved response | Turn OFF: no confidence question appears |
| `MISTAKE_CARDS` | F | A child can keep a mistake and review it later | 1. Turn on. 2. Make and save a mistake. 3. Open the mistakes page and review it | Turn OFF: no new mistake cards are created |
| `AZOUZ_MISTAKE` | F | Azouz shows a practice mistake for the child to find | 1. Turn on with GENERATED_PRACTICE. 2. Open eligible practice. 3. Check the mistake game | Turn OFF: generated practice stays unchanged |
| `TEACH_BACK` | F | The child explains the idea to a grown-up after a mission | 1. Turn on. 2. Finish a mission. 3. Check the teach-back prompt | Turn OFF: no teach-back prompt appears |
| `VOICE_PLAYBACK` | F | ON now: the browser reads questions aloud (browser voice; no audio is stored) | 1. Open a mission, press the speaker | Turn OFF: the speaker buttons go |

## The order we suggest
1. `DEMO_FAMILY` on, look at every screen with the demo children.
2. Type the email key (O18) and the bank details (O19) on the server yourself.
3. `PAYMENTS_ENABLED` on after one test payment. Keep `GUARDIAN_MANUAL_APPROVAL` off.
4. `DISTRESS_SCREEN` after you test it (O10). Then `GENERATED_PRACTICE` after the record (O16).
5. Staff safety: `VAULT_MASTER_KEY`, two-factor for each person, then `STAFF_2FA_REQUIRED`, `ADMIN_STEP_UP_REQUIRED`, `ADMIN_SHORT_SESSIONS`.
