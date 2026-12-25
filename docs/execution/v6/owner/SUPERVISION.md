# How each PR is reviewed

Mohamed sends the PR number in the project thread and Claude reviews it against this list. Kiro uses the same list before opening the PR.

## Every PR
- [ ] `scope-check.mjs` was run for this step and its output is in the PR. Every exception has a real reason.
- [ ] Every line of "Done when" of the step has a proof.
- [ ] It changes something a person can see, or says which step it prepares.
- [ ] CI is green and no test was removed, skipped or weakened.
- [ ] Section H row, tracker and gaps changed in the same PR, with proof.
- [ ] Screenshots at 375 and 1280, Arabic and English. No cut text, no sideways scroll.
- [ ] New behaviour is behind a flag that is OFF, and the old behaviour returns when it is off.
- [ ] No price, limit, plan name or count written in a page or in code.
- [ ] No secret, no child's text in a log, no new outside request without a line in the PR.

## Plans and money (VP-12, VP-13, VP-14, VP-21)
- [ ] The reference tests pass inside the repository.
- [ ] The migration was run on a copy of a database with orders and paid periods. Numbers before and after are in the PR.
- [ ] Admin: Pro worlds from 2 to 3, published, seen by a child without a release. Screenshots of the three steps.
- [ ] The amount in the quote, the order, the gateway request and the receipt is the same.
- [ ] Changing the EGP price changes no other country.
- [ ] A child account sees no price anywhere.

## The mission player (steps 07 to 11)
- [ ] A mission was finished by touch at 375, by mouse and by keyboard only, in Arabic and English.
- [ ] No explanation and no answer is in the public mission.
- [ ] Without a device voice the button is hidden.
- [ ] A picture does not give the answer.

## Content (steps 12 to 17 and 23 to 30)
- [ ] The variety report of the level is in the PR.
- [ ] Ages 7, 9, 11 and 14 get a first mission that fits them (step 04 and later).
- [ ] Two missions of each world were played by hand in both languages. The PR says which.
- [ ] A maker: made, saved, reopened, printed, with a keyboard and with a finger.
- [ ] No hint contains the answer.

## Azouz (VP-18, VP-20)
- [ ] Each action has a reason and evidence, and Undo works where it is promised.
- [ ] The ladder is enforced on the server.
- [ ] VP-20: all nine conditions of `specs/AZOUZ.md` are shown one by one. One missing means no merge.

## Stop and ask Mohamed
Turning on a flag on the live site, spending money, deleting data, publishing a legal or refund text, real payments.
