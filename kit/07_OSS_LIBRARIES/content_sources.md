# Open content and datasets for USAM Kids (commercial product)

Data file: `content_sources.csv` (41 rows: 25 USE/COND, 16 REJECT). This file explains the rules. The CSV holds the details.

**Licence-check round:** 2026-12-09, by web search against each publisher's own licence page where possible.
- `licence_verified = Y` means the licence was confirmed in this round on a publisher page or a primary repository file.
- `L` means the licence is known or reported but was **not** re-confirmed in this round. Confirm it before ingest.

This is not legal advice. Before launch, the owner's lawyer should review the share-alike bundle and every `COND` row.

## 1. Decision codes

| Code | Meaning | Examples |
|---|---|---|
| **USE** | Commercial use is allowed with attribution and no share-alike. Content can enter proprietary missions. | StoryWeaver, IM K-12 first edition, Open Up 6-8, England NC (OGL), Teach Computing (OGL), Tatoeba text, Common Voice |
| **COND** | Usable only under a stated condition: per-item licence filter, share-alike bundle, citation, or reference-only. | African Storybook (CC BY items only), GDL, CS Unplugged repo (BY-SA), RPF projects (BY-SA), Wiktionary, Commons, Tashkeela (GPL), Kaggle |
| **REJECT** | Non-commercial, no-derivatives, proprietary, or unclear. Ideas only, never content. | OpenStax, Khan Academy, Code.org, CK-12, Oxford 3000, IM v.360, Experience AI, AI4K12 materials, Hindawi |

## 2. Five findings that change earlier assumptions

1. **OpenStax is no longer a USE source.** Its current help page and the Prealgebra 2e preface both state **CC BY-NC-SA 4.0**, and commercial use needs permission. Many secondary sources, including Wikipedia, still say CC BY 4.0, which is out of date. Status: REJECT.
2. **Illustrative Mathematics is split by edition.** The first edition (2019–2021) is **CC BY 4.0** and usable. The 2024 v.360 edition is **CC BY-NC 4.0** and rejected. Every ingested item must record `source_edition`.
3. **CS Unplugged has two licences.** The GitHub repo (`uccser/cs-unplugged`) is **CC BY-SA 4.0** for content and MIT for code. The "classic" site PDFs are **CC BY-NC-SA**. Use only the repo content.
4. **CK-12 does not use CC BY-NC.** It uses a custom "Curriculum Materials License" that covers educational purposes only. It is still a REJECT.
5. **Raspberry Pi Foundation licences differ by product.** Project guides are CC BY-SA, while **Experience AI** (with Google DeepMind) is **CC BY-NC-ND 4.0**. Experience AI's Arabic translations therefore cannot be reused.

## 3. Ingest rules (mandatory for the content factory, `05_CONTENT_FACTORY`)

1. **Content ledger:** every external item gets a row with:
   - `source_id` (CSxx)
   - item URL
   - licence string, plus a dated snapshot (HTML or PDF) of the licence page
   - author, illustrator, and translator credits
   - `source_edition`
   - what we changed (`verbatim` / `adapted` / `idea-only`)

   No ledger row means no publish. E15 Validator blocks it.
2. **Attribution is rendered, not buried.** Each mission or story shows a "Credits" line. The template is in the `attribution_text` column. The full list goes in `app/docs/THIRD_PARTY.md` and on a public credits page.
3. **Share-alike bundle:** CC BY-SA content (CS Unplugged, RPF projects, Wiktionary, GDL BY-SA titles) is kept in a **separate, clearly labelled module**. Adaptations of it are released under CC BY-SA 4.0 and can be downloaded as such. Proprietary mission text, art, and code must not be merged into an SA work. Linking to it or placing it side by side is fine.
4. **GPL data (Tashkeela)** stays in a separate, internal pipeline. It is used for evaluation or training of the diacritization checker only, and is never shown to children. A lawyer reviews it before any model trained on it ships.
5. **Per-item filter first, per-platform second.** Aggregators (African Storybook, GDL, Commons, Tatoeba audio, Kaggle) mix licences. Ingest scripts must read each item's own licence field and reject anything NC, ND, unknown, or "fair use".
6. **Child-safety and cultural review (E18, plus human review)** runs on every item, including CC BY stories. Licence-clean does not mean age-appropriate. Tatoeba and Wikipedia text in particular contain adult content.
7. **Trademarks are not licensed.** Do not use the IM, OUR, StoryWeaver, Pratham, or Raspberry Pi names or logos beyond the attribution line.
8. **Frameworks are cited, not copied.** Use the names and codes of AI4K12, CASEL, CSTA, CEFR, PISA, EntreComp, and Paul-Elder for alignment. Paraphrase descriptors. Do not reproduce posters, wheels, or tables unless the licence allows it.
9. **Re-check licences** at each production wave (`00_curriculum_design.md` §4). Licences change, as OpenStax and IM v.360 show.

## 4. Coverage by domain

| Domain | Licence-clean sources | Gap |
|---|---|---|
| math | IM K-12 first edition (K-12), Open Up 6-8, England NC (OGL) | No open **Arabic** maths item bank. Translate and adapt IM first-edition items ourselves, keeping attribution. |
| eng | StoryWeaver, African Storybook (CC BY), GDL, Tatoeba, CEFR-J wordlist, Dolch word set, Gutenberg (D) | No open **decodable phonics readers** matched to a published SSP sequence. Write our own decodables (generator plus review). |
| code | Teach Computing (OGL), CS Unplugged repo (BY-SA), RPF projects (BY-SA), CSTA (cite) | Clean for proprietary use: Teach Computing only. The rest goes in the SA bundle. |
| ai | Teach Computing AI units (OGL, check), own synthetic datasets, Common Voice (CC0), Kaggle (filtered) | Every polished K-12 AI curriculum found (AI4K12, Experience AI, Day of AI) is NC or unclear. **Author AI missions in-house.** |
| ct | Wikimedia Commons (image-verification tasks), Wikipedia (link-out), CS Unplugged logic | No open critical-thinking item bank. Stanford's COR/DIG materials were not checked here. Verify them before considering. |
| ent | EntreComp (cite), PISA FL framework (cite) | No open financial-literacy content library was verified. Author in-house. |
| life | Teach Computing online-safety units (OGL) | Common Sense curriculum licence was **not verified**. Treat it as reference only. |
| Arabic (cross-domain) | StoryWeaver / GDL Arabic titles, Tatoeba ar, Common Voice ar, CAMeL Tools (code), Leipzig frequency lists (verify) | **Largest gap:** there is no licence-clean, diacritized Arabic children's reading corpus. Hindawi and KU Qisas are NC. Tashkeela is GPL and mostly classical. Plan an owner-commissioned Arabic story set (work-for-hire) as a core asset. |

## 5. Verification log (URLs checked this round)

- StoryWeaver: https://storyweaver.org.in/open-content, https://storyweaver.org.in/attributions
- African Storybook licensing (mixed CC BY / CC BY-NC): https://creativecommons.org/2017/05/22/african-storybook/, https://github.com/global-asp
- Global Digital Library: https://globalbookalliance.org/global-digital-library
- Illustrative Mathematics: https://www.illustrativemathematics.org/terms-of-use
- Open Up Resources: https://im.openupresources.org
- National curriculum (OGL via DERA records): https://www.gov.uk/government/publications/national-curriculum-in-england-mathematics-programmes-of-study
- Teach Computing terms: https://teachcomputing.org/terms-conditions
- CS Unplugged repo: https://github.com/uccser/cs-unplugged; classic site: https://classic.csunplugged.org
- Raspberry Pi CC: https://www.raspberrypi.org/creative-commons/; Experience AI: https://experience-ai.org
- Tatoeba: https://tatoeba.org/en/downloads, https://en.wiki.tatoeba.org/articles/show/cc0-contributions
- CEFR-J: https://github.com/openlanguageprofiles/olp-en-cefrj
- Tashkeela: https://sourceforge.net/projects/tashkeela/
- CAMeL Tools: https://github.com/CAMeL-Lab/camel_tools
- Leipzig: https://wortschatz.uni-leipzig.de/en/download
- Common Voice Arabic: https://datacollective.mozillafoundation.org
- OpenStax: https://help.openstax.org/s/article/Licensing-information-of-OpenStax-textbooks, https://openstax.org/books/prealgebra-2e/pages/preface
- Code.org: https://code.org/commitment
- CK-12: https://help.ck12.org/hc/en-us/articles/50990257420955-CK-12-Curriculum-Materials-License
- AI4K12: https://ai4k12.org/licensing-terms/
- Hindawi terms: https://v2.hindawi.org/en/terms
- Oxford 3000: https://www.oxfordlearnersdictionaries.com/about/wordlists/oxford3000-5000
- MIT Day of AI (conflicting): https://raise.mit.edu/resources/curricula/day-of-ai/
- Wiktionary: https://en.wiktionary.org/wiki/Wiktionary:COPY

**Not verified this round:** Book Dash, Let's Read, Khan Academy (licence known as NC), Cambridge YLE lists, UNESCO imprint licence, EntreComp imprint licence, Common Sense curriculum, Stanford DIG/COR materials, Fry list. These rows carry `L` or "to verify".
