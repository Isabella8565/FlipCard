# FlipCard

A business card manager inspired by the 1956 Rolodex.
FlipCard helps you remember people, not just store their cards.

**Open the app:** https://isabella8565.github.io/FlipCard/

## How to use it

- **Scan.** Photograph a paper business card, review the fields, and save it.
- **Connections.** Find people under **Contacts** (people you can reach now) and **Prospects** (people you met but haven't connected with yet).
- **Follow-up.** See who needs a follow-up, including people you haven't contacted for over 90 days.
- **Events.** See who you met at each event.

## Text recognition (OCR)

- The text-recognition engine is downloaded in your browser on the first scan, about 7 MB. Later scans are faster.
- The photo never leaves your browser.
- OCR is not 100% correct. Always review the fields before saving.

## Your data

No account, no login, no server. Everything is saved in your own browser.

## Demo data

The app starts with 3 invented demo Contacts, 1 invented demo Prospect and 1 invented demo Event.
All names, companies, emails and phone numbers in the demo data are fictional, with `.example` email domains and 555-style phone numbers.

## Built with Kiro

The spec is in [`.kiro/specs/flipcard/`](.kiro/specs/flipcard/): `requirements.md`, `design.md` and `tasks.md`.

## Licence

MIT, see [LICENSE](LICENSE).
The bundled [Tesseract.js](https://github.com/naptha/tesseract.js) stays under its own Apache-2.0 licence ([`public/vendor/tesseract/LICENSE-tesseract.js.md`](public/vendor/tesseract/LICENSE-tesseract.js.md)).
