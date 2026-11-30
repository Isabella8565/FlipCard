# Requirements — Business Card Manager (Resurrection)

## Introduction
Paper business cards pile up in a box. When you need someone, you search email or LinkedIn instead — and the card itself is useless. This web app brings the paper card box back to life: photograph a card, turn it into an editable contact, find it by company or meeting date, and get reminded to follow up before the relationship goes cold. It is built for international / overseas use, not for a China-only scenario: WeChat is not a required feature. The main contact channels are email and the person's LinkedIn profile.

## Glossary
- Contact: one person, created from one business card, with name, company, role, phone, email, LinkedIn profile URL, meeting date, meeting location, and meeting event.
- Card image: the photo of the paper card, kept with the contact so the original can always be checked.
- Meeting event: a trip / exhibition / conference the user attended, with a name, a place, and start/end dates — for example, SLAS in Boston, 2025-11-08 to 2025-11-10. The user creates events in the app; the app does not need to read the user's external calendar in v1.
- Follow-up list: contacts sorted by how long since last contact, longest-waiting first. Each contact also has a manual priority (High / Medium / Low) and two manual switches: needs follow-up, needs reminder.

## Requirements

### Requirement 1: Scan a card and save it as an editable contact
**User Story:** As a project manager who collects cards at international meetings and exhibitions, I want to photograph a card and get a contact I can correct, so I do not have to type everything by hand and I do not lose information when the scan is wrong.
#### Acceptance Criteria
1. WHEN the user uploads a card photo, THE app SHALL extract name, company, role, phone, email, LinkedIn profile URL, and meeting date (meeting date defaults to today and can be changed). If the card has no LinkedIn URL printed on it, the field stays blank for the user to fill in by hand.
2. WHEN extraction finishes, THE app SHALL show all extracted fields for review before saving, and the user can edit any field.
3. WHEN the user saves, THE app SHALL store the contact together with the original card image.
4. IF extraction misses or misreads a field, THEN the user can fill or fix it by hand and still save — the app never blocks saving because of a bad scan.
5. THE app SHALL let the user record a meeting location and a meeting event for each contact. The user can type a place, or pick it on a map / as a map link. Meeting location is a plain field in v1, shown with a link to open it on a map.

### Requirement 1b: Meeting events (calendar association)
**User Story:** As a user who travels to exhibitions, I want the app to know which event I was at, so cards collected at the same event are grouped together without typing the event name every time.
#### Acceptance Criteria
1. THE user can create an event in the app with a name, a place, and start/end dates — for example, SLAS, Boston, 2025-11-08 to 2025-11-10.
2. WHEN a card is uploaded on a date inside an event's date range, THE app SHALL suggest that event (and its place) as the default meeting event / meeting location, and the user can accept it or change it.
3. THE user can also pick an event by hand on the review screen, or leave the event blank.
4. In v1 the events are created by hand inside the app. Reading / syncing the user's external calendar (for example Google Calendar) is a later step, not a v1 requirement.

### Requirement 2: Find contacts by search and filter
**User Story:** As a user with a growing contact list, I want to search by name or company and filter by company and meeting date, so I can find the right person in seconds.
#### Acceptance Criteria
1. WHEN the user types a name or company, THE app SHALL show matching contacts.
2. WHEN the user picks a company, a meeting-date range, a meeting location, or a meeting event, THE app SHALL filter the list to those contacts.
3. WHEN the user opens a contact, THE app SHALL show all its fields plus the original card image.
4. Email SHALL be a clickable link that opens the user's mail app; LinkedIn profile URL SHALL be a clickable link that opens that exact LinkedIn profile in a browser.
5. LinkedIn is identified by its profile URL, not by name search. Two people with the same name are told apart by their different LinkedIn URLs, plus company, meeting event, and card photo. The app SHALL NOT guess which same-name profile is the right one by name alone. How to tell same-name profiles apart in more detail is a later discussion, not a v1 requirement.

### Requirement 3: Follow-up reminder list
**User Story:** As a user who meets many people, I want to see who I have not contacted for a while, so I remember to follow up before the connection fades.
#### Acceptance Criteria
1. WHEN the user opens the follow-up list, THE app SHALL show contacts ordered by days since last contact, longest first.
2. WHEN a contact has not been touched for more than 90 days, THE app SHALL place it near the top of the list.
3. WHEN the user records a follow-up, THE app SHALL update that contact's last-contact date so it drops down the list.
4. THE user can set a priority for each contact (High / Medium / Low), and can switch on/off "needs follow-up" and "needs reminder" for each contact by hand.
5. THE user can filter the follow-up list by priority, by "needs follow-up", and by "needs reminder".
6. THE app SHALL NOT send emails or messages automatically in version 1 — the list is a reminder only.

### Out of scope for version 1
- No WeChat integration at all — WeChat is not a required feature for this app. No email or LinkedIn account connection / sync, and no automatic messages via email or LinkedIn. Email and LinkedIn profile URL are stored as contact fields only; the user follows up manually outside the app.
- No external calendar sync in v1 (events are created by hand in the app, see Requirement 1b).
- No team sharing, no real CRM sync.
- No real client cards in the demo: use 3 invented cards only (see Design).
