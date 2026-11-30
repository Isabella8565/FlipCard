# Design — Business Card Manager

## Overview
A simple web app with three pages: Scan, Contacts, Follow-up. One flow runs through all three: scan a card → review and save → find it later → see it in the follow-up list. No login system in version 1; data is stored locally in the demo.

## Pages
1. **Scan page:** upload a card photo → extracted fields shown in an editable form → Save button. A note under the form says "Check the fields — the scan can be wrong." The form also has meeting location, meeting event, priority, "needs follow-up" and "needs reminder". If the upload date falls inside a saved event, that event is suggested as the default.
2. **Contacts page:** search box (name / company), filters for company, meeting date, meeting location, and meeting event, list of contacts. Clicking a contact opens its detail: all fields + original card image + "last contacted" date + a "Record follow-up" button. The LinkedIn profile URL is shown as a clickable link; email is shown as a clickable mail link. Meeting location is shown with a link to open it on a map.
3. **Follow-up page:** one list, sorted by days since last contact, longest first. Contacts over 90 days are marked "over 90 days — time to follow up". Filters for priority, "needs follow-up", and "needs reminder". Follow-up itself happens outside the app, by email or LinkedIn.
4. **Events (inside the app, no separate page in v1):** the user can add an event — name, place, start/end dates — from the Scan page, so later uploads in that date range can default to it.

## Data
- Contact: id, name, company, role, phone, email, linkedInUrl, meetingDate, meetingLocation, meetingEvent, priority (High / Medium / Low, default Medium), needsFollowUp (true / false), needsReminder (true / false), lastContactDate, cardImage, notes.
- Event: id, name, place, startDate, endDate.
- lastContactDate starts equal to meetingDate. Recording a follow-up sets it to today.

## Extraction
- The app sends the card photo to an image-reading step and returns the seven fields above. Extraction is treated as a best effort: the review screen is the safety net, and the demo should show one correction being made on purpose (fix one misread character, then save) rather than pretending the scan is always perfect.

## Demo data — 3 invented cards only
Do NOT use real client cards. Invent international cards:
1. A pharmaceutical client from the US, English card, with email and LinkedIn profile.
2. An equipment supplier from Europe, English card, with email and LinkedIn profile.
3. Someone met at an overseas exhibition, English card, with email and LinkedIn profile.
Demo walkthrough: scan card 1 → fix one character → save → search by company name and find them → open the follow-up list and see them near the top.

## Errors and edge cases
- Blurry photo: ask the user to retake it; do not save an empty contact.
- Missing phone or email on the card: leave the field blank and let the user fill it in or save without it.
- Duplicate card scanned twice: show the existing contact and ask whether to update it or keep both.