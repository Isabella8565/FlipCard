# FlipCard

A web app for business cards collected at international meetings and exhibitions. You scan a card, check and fix the extracted fields, save the contact, find it again later, and see who you haven't followed up with for a while.

Built for Kiroween 2026, Resurrection category.

## What it does: the 3 functions

1. **Scan**: upload a photo of a business card. The app reads the text with OCR, fills seven fields (name, company, role, phone, email, LinkedIn profile URL, meeting date), and you review and fix them before saving. The card image is saved with the contact.
2. **Contacts**: search by name or company, and filter by company, meeting location, meeting event and meeting date. Each contact has a detail view with the original card image, clickable email, LinkedIn and map links, follow-up history, priority, and editing.
3. **Follow-up**: a list sorted by priority (High, Medium, Low) and, within each priority, by how long since the last contact, so the most overdue contacts are on top. Contacts not contacted for over 90 days are flagged.

There is also an **Events** page. You create the events you attend there, and a card whose meeting date falls inside an event's dates gets that event suggested automatically.

All labels are in English.

## How the OCR works

Text recognition uses [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 (Apache-2.0), running in your browser.

- **Private:** the photo is read on your computer and is never uploaded. No account or API key is needed.
- **Bundled:** the library, its WebAssembly engine and the English language data are included in `public/vendor/tesseract/` (about 16 MB) and are loaded from the local server. Nothing is fetched from the internet.
- **Speed:** the first scan after opening the app loads the engine, which takes a few seconds. Later scans take about 2 seconds, because each card is read three times.
- **English only:** cards in Chinese or other scripts are not read correctly.
- **Meeting date:** cards rarely print one, so it is set to today unless a date such as 2025-11-09 appears on the card.

**How it reads a card**
1. **Prepares the photo:** converts it to grayscale, flattens shadows and glare, stretches the contrast, and straightens the tilt (up to 15°).
2. **Reads it three times:** each pass uses different contrast and text-layout settings. The passes are merged line by line, keeping the reading that the other passes agree with and that is most complete.
3. **Picks the fields:**
   - **Email, phone, website, LinkedIn:** found by their patterns, such as `@`, digit groups, and `www.` / `https://` / `.com`. Numbers labelled Fax are skipped.
   - **Name:** a two-to-four-word person name. It is usually large text near the top, often right above the job title and matching the email. Logos are not picked.
   - **Role:** the job-title lines right below the name, in any letter case, with two lines joined.
   - **Company:** the line with a company suffix or organisation word (Inc., Ltd., Limited, GmbH, School…), preferring one that matches the email or website domain.

**How accurate it is.** Tested on the 3 demo cards, on photo-like versions of them (rotated, blurred, noisy, JPEG), and on 3 real card photos. One of the real photos was held out: it was tested once, after the changes, without tuning.

| Image | Fields exactly right |
|---|---|
| Demo card images (clean) | 18 / 18 |
| Good photo-like versions (4° tilt, slight blur) | 18 / 18 |
| Poor photo-like versions (small, 9° tilt, blurry, noisy) | 5 / 18 |
| Real photo 1 (shadowed, logo beside the name) | 6 / 6 |
| Real photo 2 (light-gray lower-case titles, tiny website) | 5 / 6 (website missed) |
| Real photo 3, held out | 4 / 6 (one wrong letter in the name, one wrong digit in a phone) |

Accented letters (é, ó, ñ) are often misread, because only English language data is included.

For good results, fill the frame with the card, hold it flat, use even light, and avoid blur. Always check every field before saving. The review step shows the OCR confidence, which fields were not found, and the raw text it read.

**Supported images:** JPG and PNG work. iPhone HEIC photos may not open in Chrome. Change the camera setting to "Most Compatible", or convert the photo to JPG.

## How to run it locally

You need Python 3 (preinstalled on macOS) and a modern browser (Chrome, Safari, Firefox or Edge). There is nothing to install.

```bash
cd business-card-manager
python3 server.py
```

Then open **http://localhost:8000** in your browser. Stop the server with Ctrl+C. To use another port, run `python3 server.py 8080`. `npm start` runs the same command if you have Node.js installed.

Each page has its own address: http://localhost:8000/scan, `/contacts`, `/follow-up` and `/events`. You can open these directly, bookmark them, or reload on them.

**Two things to know:**
- **Use `server.py`, not `python3 -m http.server`.** The plain Python server returns a 404 when you reload on `/contacts`, `/follow-up`, `/events` or `/scan`, because those are not real files. `server.py` returns the app for those addresses and otherwise works the same. It only accepts connections from your own computer.
- **Use the local server.** Opening `index.html` directly as a file (`file://`) does not work, because the browser blocks the app's JavaScript modules.

**Where data is stored:** contacts and events are saved in your browser's `localStorage`, on your computer only. Nothing is sent to a server. On first run, the app starts with the 3 demo contacts. To start completely fresh, clear this site's data in your browser (in Chrome: DevTools → Application → Storage → Clear site data).

## Look and feel

- **Opening:** a warm afternoon desk scene. A Rolodex grows in the middle of the screen, flips a few cards, shows "FlipCard", then shrinks into the sidebar. It plays on every full page load. Click anywhere, or press Esc, Enter or Space, to skip it.
- **Layout:** the four pages (Scan, Contacts, Follow-up, Events) sit next to a small Rolodex. They are a sidebar on wide screens and a top bar on narrow ones.
- **Page flips:** switching pages flips the old page up and over like a Rolodex card while the new one rises from below, and the sidebar Rolodex turns to that page's card.
- **Reduced motion:** if your system is set to reduce motion, the opening is shortened and page flips are skipped.

## How to use it

### Scan
1. **Choose an image.** Click the upload area to choose a card photo (JPG or PNG, up to 5 MB) or drag one in. Or click **Try Demo Card**, which rotates through the 3 invented cards and skips people you have already saved.
2. **Wait for recognition.** It starts by itself and shows **Recognizing...** with a progress bar.
3. **Review the fields.** OCR can misread characters, so fix anything that's wrong. Phone and Email are lists: every phone number and email on the card is filled in, and you can add one with **+ Add phone** or **+ Add email**, or remove one with **×**. Numbers labelled Fax are not added. Above the form you see the OCR confidence, any fields it could not find, and **Text read from the card** (the raw OCR output). If recognition fails, the form stays empty and you can type the fields by hand.
4. **Set the meeting date.** If it falls inside one of your events, that event is selected and its place fills Meeting Location. You can pick a different event or type your own location.
5. **Optional details.** Set the priority, the Needs follow-up and Needs reminder switches, and notes.
6. **Save.** Click **Save Contact**. If a contact with the same name and company already exists, you see "This contact already exists" with **Save anyway** and **Cancel**. The check ignores upper and lower case, extra spaces, and titles (Dr., Mr., Ms., Mrs., Prof.). Two different people can share a name, so it only warns and never blocks.

### Contacts
- **Search** by name or company as you type.
- **Filter** by company, meeting location, meeting event and a meeting date range, then click **Apply Filters**. **Clear Filters** resets everything.
- **Order:** the list is sorted by priority (High first), then by most recent last contact.
- **Detail view:** click a contact to see all fields, the card image, the last-contact date, a mail link, a LinkedIn link and a Google Maps link for the meeting location.
- **Record Follow-up:** opens an optional note box.
  - **With a note:** it is saved with today's date in Follow-up History.
  - **With no note:** no history entry is added.
  - **Either way:** the last-contact date becomes today and the Needs follow-up flag is cleared.
- **Priority:** change it with the High / Medium / Low dropdown. It saves immediately.
- **Phones and emails:** a contact can have several of each. The detail view and the list cards show all of them, each as a clickable link (`tel:` for phones, `mailto:` for emails). Search also matches every email.
- **Edit Contact:** opens a form for all fields, with the same add and remove buttons for phones and emails. It has the same duplicate warning as Scan.
- **Delete:** asks for confirmation first.

### Follow-up
- **Order:** sorted by priority (High, Medium, Low). Within each priority, the longest since last contact comes first.
- **90-day flag:** contacts over 90 days since last contact show "Over 90 days" and "Time to follow up!".
- **Changes on each row:** change the priority, or switch Needs follow-up and Needs reminder on and off. Changes save immediately and the list re-sorts.
- **Record:** works the same as Record Follow-up on the detail view.
- **View:** opens the contact's detail view.
- **Filters:** filter by priority, Needs follow-up and Needs reminder.

### Events
- **Create an event** with a name, place, start date and end date, then click **Create Event**. The end date can't be before the start date. After you pick a start date, the end date is set to the same day, so its calendar opens on the right month.
- **Event list:** shows each event's dates, with its place as a map link.
- **Suggestion:** any card with a meeting date inside an event's dates (start and end days included) gets that event suggested on the Scan page.

## Demo walkthrough (the 3 invented demo cards)

All names, companies, phone numbers and emails on these cards are invented. The card images are in `public/demo-cards/`.

| Card | Person |
|---|---|
| PharmaTech Inc. | Dr. Sarah Johnson, Senior Product Manager |
| BioLab Equipment GmbH | Markus Schmidt, Sales Director, Europe |
| MediCare Innovations | Alex Chen, Chief Technology Officer |

1. On **Events**, create *SLAS 2025*, place *Boston*, 2025-11-08 to 2025-11-10.
2. On **Scan**, click **Try Demo Card**. Recognition runs, and the review form fills in. Check the fields. Set the meeting date to 2025-11-09, and SLAS 2025 and Boston fill in. Click **Save Contact**.
3. On **Contacts**, search "Johnson" and open the contact.
4. On **Follow-up**, find the contact in the list. Meeting dates more than 90 days ago are flagged.
5. Repeat for the other two cards.

The demo card images are clean, so OCR reads them with no mistakes. To show a correction, scan a photo of a printed card instead.

If the 3 demo contacts are already saved (they are on first run), saving a scanned demo card shows the duplicate warning. Use **Save anyway**, or clear the site data first for a clean demo.

## Project structure

```
business-card-manager/
├── index.html                 # Page shell
├── server.py                  # Local server (reload works on every page)
├── public/demo-cards/         # Invented demo card images
├── public/vendor/tesseract/   # Tesseract.js, its engine and English data (bundled, Apache-2.0)
├── src/
│   ├── index.js               # Router
│   ├── components/navigation.js   # Rolodex sidebar / top bar
│   ├── components/rolodex3d.js    # The 3D Rolodex (CSS 3D)
│   ├── components/intro.js        # Opening animation
│   ├── components/page-flip.js    # Rolodex flip between pages
│   ├── components/list-field.js # Phone/email list fields with add and remove
│   ├── data/contacts.js       # Contact storage (localStorage), duplicate check, follow-up history
│   ├── data/events.js         # Event storage and date-range suggestion
│   ├── pages/scan.js          # Scan page
│   ├── pages/contacts.js      # Contacts list, detail view, edit form
│   ├── pages/followup.js      # Follow-up page
│   ├── pages/events.js        # Events page
│   ├── utils/ocr.js           # Tesseract.js OCR and turning OCR text into the seven fields
│   ├── utils/extraction.js    # Demo card rotation, validation, date helpers
│   └── styles/main.css
├── requirements.md, design.md, tasks.md
└── package.json
```

Plain HTML, CSS and JavaScript modules, with no build step. Tesseract.js is bundled in `public/vendor/tesseract/`. Font Awesome icons load from a CDN.
