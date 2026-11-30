// Contacts page implementation for Stage 3
import { contactStore, getPhones, getEmails, isConnected, PERSON_ROLES } from '../data/contacts.js';
import { getContactsGroup } from '../components/navigation.js';
import { eventStore, contactIsAtEvent } from '../data/events.js';
import { meetingDateHint } from '../utils/event-date.js';
import { formatDate } from '../utils/date-format.js';
import { REMINDER_MODES, reminderModeOf, nextReminderDate, reminderStatus } from '../utils/reminders.js';
import { renderListField, readListField, wireListField } from '../components/list-field.js';
import { getDaysSinceLastContact, formatPhoneNumber, formatTimeSinceLastContact, formatDaysAgo, isValidEmail, isValidLinkedInUrl } from '../utils/extraction.js';

const PRIORITIES = ['High', 'Medium', 'Low'];

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Links for every phone and email of a contact
const telHref = p => 'tel:' + String(p).replace(/[^\d+]/g, '');
const mailHref = e => 'mailto:' + encodeURIComponent(e).replace(/%40/g, '@');

function phoneLinks(contact, { stop = false } = {}) {
    const extra = stop ? ' onclick="event.stopPropagation();"' : '';
    return getPhones(contact).map(p =>
        `<a href="${esc(telHref(p))}" class="contact-link phone-link"${extra}><i class="fas fa-phone"></i> ${esc(formatPhoneNumber(p))}</a>`);
}

// "Remind me": every 1 week / 2 weeks / 1 month, or on a specific date (for Needs reminder)
function reminderChoiceHTML(c, idPrefix) {
    const mode = reminderModeOf(c);
    return `
        <div class="reminder-choice" id="${idPrefix}reminderChoice">
            <label for="${idPrefix}reminderMode">Remind me</label>
            <div class="reminder-choice-row">
                <select id="${idPrefix}reminderMode" class="reminder-mode">
                    ${REMINDER_MODES.map(m => `<option value="${m.value}" ${mode === m.value ? 'selected' : ''}>${m.label}</option>`).join('')}
                </select>
                <span class="reminder-date-wrap" id="${idPrefix}reminderDateWrap" ${mode === 'date' ? '' : 'hidden'}>
                    <input type="date" id="${idPrefix}reminderDate" class="reminder-date" value="${esc(c.reminderDate || '')}" aria-label="Reminder date">
                </span>
            </div>
        </div>`;
}
function nextReminderHTML(c) {
    const next = nextReminderDate(c);
    const status = reminderStatus(next);
    return `<span class="reminder-next">Next reminder: ${next ? esc(formatDate(next)) : 'choose a date'}</span>
        <span class="reminder-status is-${status.kind}">${esc(status.text)}</span>`;
}
// On a narrow screen an email may wrap only after "@" or before a "."; nothing changes on wide screens
const emailBreaks = e => esc(e).replace(/@/g, '@<wbr>').replace(/\./g, '<wbr>.');
function emailLinks(contact, { stop = false } = {}) {
    const extra = stop ? ' onclick="event.stopPropagation();"' : '';
    return getEmails(contact).map(e =>
        `<a href="${esc(mailHref(e))}" class="contact-link email-link"${extra}><i class="fas fa-envelope"></i> <span class="email-text">${emailBreaks(e)}</span></a>`);
}

// A person can be saved with any free-text name, or none at all
const displayName = c => String(c.name || '').trim() || 'Unnamed person';

// The extra notes a person can have; all optional, all free text
const PERSON_NOTES = [
    { key: 'whereMet', label: 'Where you met', type: 'text', placeholder: 'e.g. Alex\'s talk at an academic conference' },
    { key: 'talkedAbout', label: 'What you talked about', type: 'textarea', placeholder: 'e.g. His work on AI for Science' },
    { key: 'whyContact', label: 'Why you want to contact them', type: 'textarea', placeholder: 'e.g. To learn more about his research' },
    { key: 'whenToContact', label: 'When to contact them', type: 'text', placeholder: 'e.g. After the conference, next month' },
    { key: 'whatToAsk', label: 'What to ask them', type: 'textarea', placeholder: 'e.g. Whether his lab shares its data' }
];

// On this page no field is required. Only what is typed is checked: emails must look like
// emails and a LinkedIn link must look like a LinkedIn profile.
function validatePerson(data) {
    const errors = {};
    const bad = (data.emails || []).filter(e => e && !isValidEmail(String(e).trim()));
    if (bad.length) errors.emails = `Please enter a valid email address: ${bad.join(', ')}`;
    if (data.linkedInUrl && !isValidLinkedInUrl(data.linkedInUrl)) errors.linkedInUrl = 'Please enter a valid LinkedIn profile URL';
    return { isValid: Object.keys(errors).length === 0, errors };
}

function priorityOf(contact) {
    return PRIORITIES.includes(contact.priority) ? contact.priority : 'Medium';
}
// Priority as shown on the Contacts page. A Want to Connect person's priority is open:
// it stays empty ('') until the user picks one. Connected people keep the Medium default.
function shownPriority(contact) {
    if (PRIORITIES.includes(contact.priority)) return contact.priority;
    return isConnected(contact) ? 'Medium' : '';
}
// High / Medium / Low options; Want to Connect people also get an empty "Not set" option
function priorityOptions(contact) {
    const current = shownPriority(contact);
    return (isConnected(contact) ? '' : `<option value="" ${current === '' ? 'selected' : ''}>Not set</option>`) +
        PRIORITIES.map(p => `<option value="${p}" ${current === p ? 'selected' : ''}>${p}</option>`).join('');
}
const priorityBadge = contact => shownPriority(contact)
    ? `<span class="priority-badge priority-${shownPriority(contact).toLowerCase()}">${shownPriority(contact)}</span>` : '';

export function renderContactsPage(container) {
    let currentState = {
        view: 'list', // 'list', 'detail', 'edit' or 'add'
        quickNoteOpen: false,
        addDraft: null,
        addErrors: {},
        addDuplicate: null,
        followUpFormOpen: false,
        editErrors: {},
        editDuplicate: null,
        editDraft: null,
        selectedContactId: null,
        searchQuery: '',
        filters: {
            company: '',
            meetingLocation: '',
            meetingEvent: '',
            dateFrom: '',
            dateTo: ''
        },
        message: null
    };

    // Initialize
    function init() {
        // From an event on the Events page: show only the people met at that event
        const eventName = sessionStorage.getItem('contacts-filter-event');
        if (eventName !== null) {
            sessionStorage.removeItem('contacts-filter-event');
            currentState.filters.meetingEvent = eventName;
        }
        const openId = sessionStorage.getItem('open-contact-id');
        if (openId) {
            sessionStorage.removeItem('open-contact-id');
            if (contactStore.getContactById(openId)) {
                currentState.view = 'detail';
                currentState.selectedContactId = openId;
            }
        }
        render();
    }

    // Main render function
    let ownNode = null;   // first element this page drew; gone once another page (or a new copy of this one) draws
    function render() {
        container.innerHTML = getPageHTML();
        ownNode = container.firstElementChild;
        attachEventListeners();
    }

    // Get page HTML based on current state
    function getPageHTML() {
        if (currentState.view === 'add') {
            return renderAddForm();
        } else if (currentState.view === 'edit' && currentState.selectedContactId) {
            return renderEditForm();
        } else if (currentState.view === 'detail' && currentState.selectedContactId) {
            return renderContactDetail();
        } else {
            return renderContactsList();
        }
    }

    // Render contacts list view
    function renderContactsList() {
        const contacts = getFilteredContacts();
        const companies = contactStore.getUniqueCompanies();
        const locations = contactStore.getUniqueMeetingLocations();
        const events = contactStore.getUniqueMeetingEvents();
        // Filters already set (for example arriving from an event on the Events page) show as
        // small chips; the full panel opens only from the Filters button
        const activeFilters = Object.values(currentState.filters).filter(Boolean).length;
        const filtersShown = !!currentState.filtersOpen;
        const chipLabels = {
            meetingEvent: v => v, company: v => v, meetingLocation: v => v,
            dateFrom: v => `From ${formatDate(v)}`, dateTo: v => `To ${formatDate(v)}`
        };
        const chips = filtersShown ? [] : Object.entries(currentState.filters)
            .filter(([k, v]) => v && chipLabels[k])
            .map(([k, v]) => `<span class="filter-chip">${esc(chipLabels[k](v))}<button type="button" class="filter-chip-remove" data-filter="${k}" aria-label="Remove filter ${esc(chipLabels[k](v))}">×</button></span>`);
        
        return `
            <div class="page-header">
                <h1><i class="fas fa-address-book"></i> ${({ 'connected': 'Contacts', 'not-connected': 'Prospects' })[getContactsGroup()] || 'Connections'}</h1>
            </div>
            
            ${renderStatusMessage()}
            ${getContactsGroup() === 'not-connected' ? renderQuickNote() : ''}
            
            <!-- Only the search box shows; the other filters open from the Filters button -->
            <div class="search-filters list-search">
                <div class="list-search-row">
                    <input 
                        type="text" 
                        id="searchInput" 
                        aria-label="Search by name or company"
                        placeholder="Search by name or company"
                        value="${currentState.searchQuery}"
                    >
                    <button type="button" class="btn btn-secondary" id="toggleFiltersBtn" aria-expanded="${filtersShown}" aria-controls="moreFilters">
                        <i class="fas fa-sliders-h"></i> Filters${activeFilters ? ` (${activeFilters})` : ''}
                    </button>
                </div>
                ${chips.length ? `<div class="filter-chips" id="filterChips">${chips.join('')}</div>` : ''}
                ${filtersShown ? `
                <div class="list-filters" id="moreFilters">
                <div class="filter-row">
                    <div class="filter-group">
                        <label for="companyFilter">Company</label>
                        <select id="companyFilter">
                            <option value="">All companies</option>
                            ${companies.map(company => `
                                <option value="${company}" ${currentState.filters.company === company ? 'selected' : ''}>
                                    ${company}
                                </option>
                            `).join('')}
                        </select>
                    </div>
                    
                    <div class="filter-group">
                        <label for="locationFilter">Meeting Location</label>
                        <select id="locationFilter">
                            <option value="">All locations</option>
                            ${locations.map(location => `
                                <option value="${location}" ${currentState.filters.meetingLocation === location ? 'selected' : ''}>
                                    ${location}
                                </option>
                            `).join('')}
                        </select>
                    </div>
                    
                    <div class="filter-group">
                        <label for="eventFilter">Meeting Event</label>
                        <select id="eventFilter">
                            <option value="">All events</option>
                            ${events.map(event => `
                                <option value="${event}" ${currentState.filters.meetingEvent === event ? 'selected' : ''}>
                                    ${event}
                                </option>
                            `).join('')}
                        </select>
                    </div>
                </div>
                
                <div class="filter-row">
                    <div class="filter-group">
                        <label for="dateFrom">Meeting Date From</label>
                        <input type="date" id="dateFrom" value="${currentState.filters.dateFrom}">
                    </div>
                    
                    <div class="filter-group">
                        <label for="dateTo">Meeting Date To</label>
                        <input type="date" id="dateTo" value="${currentState.filters.dateTo}">
                    </div>
                </div>
                
                <div class="filter-actions">
                    <button class="btn btn-secondary" id="clearFiltersBtn">
                        <i class="fas fa-times"></i> Clear Filters
                    </button>
                    <button class="btn btn-primary" id="applyFiltersBtn">
                        <i class="fas fa-filter"></i> Apply Filters
                    </button>
                </div>
                </div>` : ''}
            </div>
            
            <p class="helper-text list-count">${contacts.length} contact(s) found. Click on a contact to view details.</p>
            
            ${contacts.length > 0 ? renderContactsGrid(contacts) : renderEmptyState()}
        `;
    }

    // Render contact detail view
    function renderContactDetail() {
        const contact = contactStore.getContactById(currentState.selectedContactId);
        
        if (!contact) {
            currentState.view = 'list';
            currentState.selectedContactId = null;
            showMessage('error', 'Contact not found.');
            return renderContactsList();
        }
        if (isQuickNotePerson(contact)) return renderQuickNoteDetail(contact);
        
        const notProvided = '<span class="not-provided">Not provided</span>';
        const lastContact = contact.lastContactDate
            ? formatTimeSinceLastContact(contact.lastContactDate).replace(/^Contacted /, '')
            : '';
        const companyRole = [contact.role, contact.company].filter(v => String(v || '').trim()).map(esc).join(', ');
        const contactLine = (label, value) => `
                        <div class="dv-line">
                            <span class="dv-label">${label}</span>
                            <span class="dv-value">${value || notProvided}</span>
                        </div>`;
        const statusToggle = (key, cls, icon, label) => `
                                    <label class="status-toggle">
                                        <input type="checkbox" class="detail-status-switch" data-field="${key}" ${contact[key] ? 'checked' : ''}>
                                        <span class="status-indicator ${cls} ${contact[key] ? '' : 'is-off'}"><i class="fas fa-${icon}"></i> ${label}</span>
                                    </label>`;
        const priority = shownPriority(contact);

        // Top (version C): name, company and role, priority / status / card link, then
        // phone, email and LinkedIn on their own lines. Bottom (version B): Meeting and
        // Follow-up side by side, the notes on their own line below.
        return `
            <div>
                <div class="back-button" id="backToList">
                    <i class="fas fa-arrow-left"></i> Back
                </div>

                ${renderStatusMessage()}

                <div class="contact-detail dv-page"><div>
                <div class="detail-top">
                    <h1 class="dv-name">${esc(displayName(contact))}</h1>
                    <p class="dv-company">${companyRole || notProvided}</p>
                    <div class="dv-badges">
                        <select id="prioritySelect" aria-label="Change priority"
                            class="priority-badge-select priority-${priority ? priority.toLowerCase() : 'none'}">
                            ${priorityOptions(contact)}
                        </select>
                        ${isConnected(contact)
                            ? '<span class="connection-status">Contact</span>'
                            : '<span class="connection-tag">Prospect</span>'}
                        ${contact.cardImage
                            ? `<button type="button" class="dv-card-link" id="cardThumbBtn" data-src="${esc(contact.cardImage)}"
                                   aria-label="Open the full business card image">[ Card image ]</button>`
                            : '<span class="dv-card-link is-empty">[ Card image: Not provided ]</span>'}
                    </div>
                    <div class="dv-lines">
                        ${contactLine('Phone', phoneLinks(contact).join(''))}
                        ${contactLine('Email', emailLinks(contact).join(''))}
                        ${contactLine('LinkedIn', contact.linkedInUrl
                            ? `<a href="${esc(contact.linkedInUrl)}" target="_blank" rel="noopener" class="contact-link"><i class="fab fa-linkedin"></i> View LinkedIn Profile</a>`
                            : '')}
                        ${contact.website ? contactLine('Website',
                            `<a href="${esc(/^https?:\/\//i.test(contact.website) ? contact.website : 'https://' + contact.website)}" target="_blank" rel="noopener" class="contact-link" id="detailWebsite"><i class="fas fa-globe"></i> ${esc(contact.website)}</a>`) : ''}
                    </div>
                </div>

                <div class="dv-boxes">
                    <div class="detail-section dv-box" id="meetingBox">
                        <h3><i class="fas fa-calendar-alt"></i> Meeting</h3>
                        <div class="dv-grid">
                            <div class="detail-field">
                                <div class="detail-label">Event</div>
                                <div class="detail-value">${esc(contact.meetingEvent) || notProvided}</div>
                            </div>
                            <div class="detail-field">
                                <div class="detail-label">Date</div>
                                <div class="detail-value">${contact.meetingDate ? `<span class="date-display">${esc(formatDate(contact.meetingDate))}</span>` : notProvided}</div>
                            </div>
                            <div class="detail-field dv-wide">
                                <div class="detail-label">Location</div>
                                <div class="detail-value">
                                    ${contact.meetingLocation ? 
                                        `<a href="https://maps.google.com/?q=${encodeURIComponent(contact.meetingLocation)}" 
                                           target="_blank" class="map-link">
                                            <i class="fas fa-map-marker-alt"></i> ${contact.meetingLocation}
                                        </a>` : 
                                        notProvided
                                    }
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="detail-section dv-box" id="followUpBox">
                        <h3><i class="fas fa-bell"></i> Follow-up</h3>
                        <div class="dv-grid">
                            <div class="detail-field">
                                <div class="detail-label">Last contact</div>
                                <div class="detail-value">${lastContact || notProvided}</div>
                                ${contact.lastContactDate ? `<div class="helper-text"><span class="date-display">${esc(formatDate(contact.lastContactDate))}</span></div>` : ''}
                            </div>
                            <div class="detail-field dv-wide">
                                <div class="detail-label">Status</div>
                                <div class="detail-value dv-status">
                                    ${statusToggle('needsFollowUp', 'needs-followup', 'flag', 'Needs follow-up')}
                                    ${statusToggle('needsReminder', 'needs-reminder', 'bell', 'Needs reminder')}
                                </div>
                            </div>
                            ${contact.needsReminder ? `
                            <div class="detail-field dv-wide dv-reminder">
                                ${reminderChoiceHTML(contact, 'detail_')}
                                <div class="reminder-next-line" id="detailReminderNext">${nextReminderHTML(contact)}</div>
                            </div>` : ''}
                        </div>
                        <!-- Record Follow-up lives with the follow-up information it updates -->
                        <div class="dv-box-action">
                            <button class="btn btn-secondary" id="recordFollowUpBtn">
                                <i class="fas fa-check-circle"></i> Record Follow-up
                            </button>
                        </div>
                    </div>
                </div>

                <div class="detail-section" id="notesBox">
                    <h3><i class="fas fa-sticky-note"></i> Notes</h3>
                    <div class="detail-value" style="white-space: pre-wrap;">${esc(contact.notes) || notProvided}</div>
                </div>

                <div class="detail-section" id="followUpHistorySection">
                    <h3><i class="fas fa-history"></i> Follow-up History</h3>
                    ${currentState.followUpFormOpen ? `
                        <div class="form-group">
                            <label for="followUpNote">Note (${esc(formatDate(todayString()))})</label>
                            <textarea id="followUpNote" placeholder="What happened in this follow-up?"></textarea>
                        </div>
                        <div class="action-buttons">
                            <button class="btn btn-success" id="saveFollowUpBtn"><i class="fas fa-check"></i> Save Follow-up</button>
                            <button class="btn btn-secondary" id="cancelFollowUpBtn">Cancel</button>
                        </div>
                    ` : ''}
                    ${historyEntries(contact).length > 0 ? `
                        <ul id="followUpHistoryList" style="list-style: none; padding: 0; margin: 0;">
                            ${historyEntries(contact).map(entry => `
                                <li style="padding: 0.5rem 0; border-bottom: 1px solid #eee;">
                                    <strong class="date-display">${esc(formatDate(entry.date))}</strong>
                                    <div style="white-space: pre-wrap;">${esc(entry.note)}</div>
                                </li>
                            `).join('')}
                        </ul>
                    ` : '<p class="helper-text">No follow-ups recorded yet.</p>'}
                </div>
                
                <div class="action-buttons">
                    <button class="btn btn-secondary" id="editContactBtn">
                        <i class="fas fa-edit"></i> Edit Contact
                    </button>
                    <button class="btn btn-secondary" id="deleteContactBtn">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>
                </div></div>
            </div>
        `;
    }
    // One block to add a person: click it, type, paste or dictate (phone keyboard voice
    // input), then Save. The text is saved exactly as typed, as the new person's notes.
    function renderQuickNote() {
        if (!currentState.quickNoteOpen) {
            return `
            <button type="button" class="quick-note-block" id="quickNoteOpen">
                <i class="fas fa-user-plus"></i>
                <span>
                    <strong>Add a person</strong>
                    <span class="helper-text">Type, paste or dictate anything about someone you want to contact later.</span>
                </span>
            </button>`;
        }
        return `
            <div class="quick-note-open">
                <div class="form-group">
                    <label for="quickNoteNewName">Name</label>
                    <input type="text" id="quickNoteNewName" placeholder="e.g. Alex" autocomplete="off">
                </div>
                <div class="form-group">
                    <label for="quickNoteText">What you noted</label>
                    <textarea id="quickNoteText" rows="6" autocapitalize="sentences" spellcheck="true"
                        placeholder="e.g. Just listened to Alex's talk at MIT, he is CTO at BioLab"></textarea>
                </div>
                <div class="form-grid quick-note-meeting">
                    <div class="form-group">
                        <label for="quickNoteEvent">Meeting Event</label>
                        <select id="quickNoteEvent">
                            <option value="">No event</option>
                            ${eventStore.getAllEvents().map(ev => `<option value="${esc(ev.id)}">${esc(ev.name)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="quickNoteDate">Meeting Date</label>
                        <input type="date" id="quickNoteDate">
                        <div class="helper-text meeting-date-hint" id="quickNoteDateHint"></div>
                    </div>
                </div>
                <div class="form-group quick-note-priority">
                    <label for="quickNotePriority">Priority</label>
                    <select id="quickNotePriority">
                        <option value="" selected>Not set</option>
                        ${PRIORITIES.map(p => `<option value="${p}">${p}</option>`).join('')}
                    </select>
                </div>
                <div class="action-buttons">
                    <button type="button" class="btn btn-primary" id="quickNoteSave"><i class="fas fa-save"></i> Save</button>
                    <button type="button" class="btn btn-secondary" id="quickNoteCancel">Cancel</button>
                </div>
            </div>`;
    }

    // A person saved from Quick capture who has nothing but a name and the typed text.
    // Once anything else is added (for example through Edit Contact or a scan merge),
    // the full detail view is used again.
    function isQuickNotePerson(contact) {
        if (contact.source !== 'quick-note') return false;
        const filled = v => String(v ?? '').trim() !== '';
        const other = ['company', 'role', 'linkedInUrl', 'website', 'meetingDate', 'meetingLocation',
            'meetingEvent', 'personRole', 'connectionNote', 'cardImage', ...PERSON_NOTES.map(n => n.key)];
        return !other.some(k => filled(contact[k])) && getPhones(contact).length === 0 && getEmails(contact).length === 0;
    }
    // Detail view for a Quick capture person: a small name box and a large box with
    // the typed text. Both are saved exactly as typed, with no checks.
    function renderQuickNoteDetail(contact) {
        return `
            <div>
                <div class="back-button" id="backToList">
                    <i class="fas fa-arrow-left"></i> Back
                </div>
                <div class="page-header">
                    <h1><i class="fas fa-user-circle"></i> ${esc(displayName(contact))}</h1>
                </div>
                ${renderStatusMessage()}
                <div class="detail-section quick-note-detail">
                    <div class="form-group">
                        <label for="quickNoteName">Name</label>
                        <input type="text" id="quickNoteName" value="${esc(contact.name)}" placeholder="Type a name" autocomplete="off">
                    </div>
                    <div class="form-group">
                        <label for="quickNoteDetailText">What you noted</label>
                        <textarea id="quickNoteDetailText" rows="8" spellcheck="true">${esc(contact.notes)}</textarea>
                    </div>
                    <div class="form-group quick-note-priority">
                        <label for="quickNoteDetailPriority">Priority</label>
                        <select id="quickNoteDetailPriority">${priorityOptions(contact)}</select>
                    </div>
                    <div class="action-buttons">
                        <button type="button" class="btn btn-primary" id="quickNoteDetailSave"><i class="fas fa-save"></i> Save</button>
                        <button class="btn btn-secondary" id="editContactBtn">
                            <i class="fas fa-edit"></i> Edit Contact
                        </button>
                        <button class="btn btn-secondary" id="deleteContactBtn">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // The three layers of a person (role, company and connection, connection status)
    // and the optional notes about them
    function renderAboutPerson(contact) {
        const notSet = '<span class="not-provided">Not provided</span>';
        const row = (label, value, multiline = false) => `
            <div class="detail-field">
                <div class="detail-label">${label}</div>
                <div class="detail-value"${multiline ? ' style="white-space: pre-wrap;"' : ''}>${value}</div>
            </div>`;
        return `
            <div class="detail-section" id="aboutPerson">
                <h3><i class="fas fa-user-tag"></i> About This Person</h3>
                ${row('Role', esc(contact.personRole) || notSet)}
                ${row('Company and connection', esc(contact.connectionNote) || notSet)}
                ${row('Connection status', isConnected(contact)
                    ? '<span class="connection-status">Contact</span>'
                    : '<span class="connection-tag">Prospect</span>')}
                ${PERSON_NOTES.map(n => row(n.label, esc(contact[n.key]) || notSet, n.type === 'textarea')).join('')}
            </div>`;
    }

    // The optional notes as form fields (used by Add a person and Edit Contact)
    function personNoteFields(d, prefix) {
        return PERSON_NOTES.map(n => `
            <div class="form-group">
                <label for="${prefix}${n.key}">${n.label}</label>
                ${n.type === 'textarea'
                    ? `<textarea id="${prefix}${n.key}" placeholder="${esc(n.placeholder)}">${esc(d[n.key])}</textarea>`
                    : `<input type="text" id="${prefix}${n.key}" value="${esc(d[n.key])}" placeholder="${esc(n.placeholder)}">`}
            </div>`).join('');
    }

    function personRoleSelect(d, id) {
        return `
            <select id="${id}">
                <option value="">Not set</option>
                ${PERSON_ROLES.map(r => `<option value="${r}" ${d.personRole === r ? 'selected' : ''}>${r}</option>`).join('')}
            </select>`;
    }

    // Add a person: anyone you want to contact later, with or without a business card.
    // Every field is optional, the name too.
    function renderAddForm() {
        const d = currentState.addDraft || {};
        const errors = currentState.addErrors || {};
        return `
            <div>
                <div class="back-button" id="cancelAddTop"><i class="fas fa-arrow-left"></i> Back</div>
                <div class="page-header">
                    <h1><i class="fas fa-user-plus"></i> Add a Person</h1>
                </div>
                ${renderStatusMessage()}
                ${currentState.addDuplicate ? `
                    <div class="status-message status-warning" id="addDuplicateWarning" role="alert">
                        <i class="fas fa-exclamation-triangle"></i>
                        <span>
                            <strong>This contact already exists.</strong><br>
                            ${esc(displayName(currentState.addDuplicate))} is already saved. Save another one anyway?
                        </span>
                    </div>
                    <div class="action-buttons" id="addDuplicateActions">
                        <button type="button" class="btn btn-success" id="confirmAddDuplicateBtn"><i class="fas fa-save"></i> Save anyway</button>
                        <button type="button" class="btn btn-secondary" id="cancelAddDuplicateBtn">Cancel</button>
                    </div>
                ` : ''}
                ${d.capturedFrom ? `
                    <div class="quick-capture-source">
                        <div class="detail-label">From your sentence</div>
                        <div class="quick-capture-quote">${esc(d.capturedFrom)}</div>
                    </div>` : ''}
                <form id="addPersonForm" novalidate>
                    <div class="form-grid">
                        <div class="form-group">
                            <label for="add_name">Name</label>
                            <input type="text" id="add_name" value="${esc(d.name)}" placeholder="Anything you will recognise, e.g. the professor from the MIT talk on AI for Science">
                        </div>
                        <div class="form-group">
                            <label for="add_personRole">Role</label>
                            ${personRoleSelect(d, 'add_personRole')}
                        </div>
                        <div class="form-group">
                            <label for="add_company">Company</label>
                            <input type="text" id="add_company" value="${esc(d.company)}" placeholder="e.g. BioLab">
                        </div>
                        <div class="form-group">
                            <label for="add_role">Job title</label>
                            <input type="text" id="add_role" value="${esc(d.role)}" placeholder="e.g. CTO">
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="add_connectionNote">Company and connection</label>
                        <input type="text" id="add_connectionNote" value="${esc(d.connectionNote)}" placeholder="One sentence, e.g. Alex at BioLab. He sells glass reactors I need in my project">
                    </div>

                    <h3 class="form-subhead">How to reach them</h3>
                    <p class="helper-text">Add a phone, email or LinkedIn and they count as Contacts. Leave these empty and they go under Prospects.
                        <span class="connection-preview" id="addStatusPreview"></span></p>
                    <div class="form-grid">
                        ${renderListField({ key: 'phones', idPrefix: 'add_', label: 'Phone', addLabel: 'Add phone', type: 'tel',
                            values: d.phones || [], placeholder: 'Phone number with country code', error: errors.phones })}
                        ${renderListField({ key: 'emails', idPrefix: 'add_', label: 'Email', addLabel: 'Add email', type: 'email',
                            values: d.emails || [], placeholder: 'Email address', error: errors.emails })}
                        <div class="form-group">
                            <label for="add_linkedInUrl">LinkedIn URL</label>
                            <input type="url" id="add_linkedInUrl" value="${esc(d.linkedInUrl)}" placeholder="https://linkedin.com/in/...">
                            ${errors.linkedInUrl ? `<div class="error-message">${esc(errors.linkedInUrl)}</div>` : ''}
                        </div>
                    </div>

                    <h3 class="form-subhead">Notes for later</h3>
                    <div class="form-grid">
                        ${personNoteFields(d, 'add_')}
                    </div>

                    <div class="action-buttons">
                        <button type="submit" class="btn btn-primary" id="saveAddBtn"><i class="fas fa-save"></i> Save Person</button>
                        <button type="button" class="btn btn-secondary" id="cancelAddBtn">Cancel</button>
                    </div>
                </form>
            </div>
        `;
    }

    // Only history entries that have a note (hides older empty "No note" entries)
    function historyEntries(contact) {
        return (contact.followUpHistory || []).filter(e => e.note && e.note.trim());
    }

    // Local date as YYYY-MM-DD
    function todayString() {
        const d = new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    // Render edit form
    function renderEditForm() {
        const contact = contactStore.getContactById(currentState.selectedContactId);
        if (!contact) {
            currentState.view = 'list';
            currentState.selectedContactId = null;
            return renderContactsList();
        }
        const d = currentState.editDraft || contact;
        const errors = currentState.editErrors || {};
        const field = (id, label, type = 'text', required = false) => `
            <div class="form-group">
                <label for="edit_${id}">${label}${required ? ' *' : ''}</label>
                <input type="${type}" id="edit_${id}" value="${esc(d[id])}">
                ${errors[id] ? `<div class="helper-text" style="color:#e74c3c;">${esc(errors[id])}</div>` : ''}
            </div>`;
        return `
            <div>
                <div class="back-button" id="cancelEditTop"><i class="fas fa-arrow-left"></i> Back to Contact</div>
                <div class="page-header">
                    <h1><i class="fas fa-edit"></i> Edit Contact</h1>
                </div>
                ${renderStatusMessage()}
                ${currentState.editDuplicate ? `
                    <div class="status-message status-warning" id="editDuplicateWarning" role="alert">
                        <i class="fas fa-exclamation-triangle"></i>
                        <span>
                            <strong>This contact already exists.</strong><br>
                            ${esc(currentState.editDuplicate.name)} at ${esc(currentState.editDuplicate.company)} is already saved.
                            Save these changes anyway?
                        </span>
                    </div>
                    <div class="action-buttons" id="editDuplicateActions">
                        <button type="button" class="btn btn-success" id="confirmEditDuplicateBtn"><i class="fas fa-save"></i> Save anyway</button>
                        <button type="button" class="btn btn-secondary" id="cancelEditDuplicateBtn">Cancel</button>
                    </div>
                ` : ''}
                <form id="editContactForm" novalidate>
                    <div class="form-grid">
                        ${field('name', 'Name')}
                        ${field('company', 'Company')}
                        ${field('role', 'Role/Title')}
                        ${renderListField({ key: 'phones', idPrefix: 'edit_', label: 'Phone', addLabel: 'Add phone', type: 'tel',
                            values: d.phones || getPhones(d), placeholder: 'Phone number with country code', error: errors.phones })}
                        ${renderListField({ key: 'emails', idPrefix: 'edit_', label: 'Email', addLabel: 'Add email', type: 'email',
                            values: d.emails || getEmails(d), placeholder: 'Email address', error: errors.emails })}
                        ${field('linkedInUrl', 'LinkedIn URL', 'url')}
                        ${field('website', 'Website')}
                        ${field('meetingDate', 'Meeting Date', 'date')}
                        ${field('meetingLocation', 'Meeting Location')}
                        <div class="form-group">
                            <label for="edit_meetingEvent">Meeting Event</label>
                            <select id="edit_meetingEvent">
                                <option value="">No event</option>
                                ${eventStore.getAllEvents().map(ev => `<option value="${esc(ev.id)}" ${contactIsAtEvent(d, ev) ? 'selected' : ''}>${esc(ev.name)}</option>`).join('')}
                                ${d.meetingEvent && !eventStore.getAllEvents().some(ev => contactIsAtEvent(d, ev))
                                    // An older typed name that matches no event: kept until another choice is made
                                    ? `<option value="keep-typed-name" selected>${esc(d.meetingEvent)} (not in your events)</option>` : ''}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="edit_priority">Priority</label>
                            <select id="edit_priority">
                                ${priorityOptions(d)}
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="edit_notes">Notes</label>
                        <textarea id="edit_notes">${esc(d.notes)}</textarea>
                    </div>
                    <div class="form-group">
                        <label><input type="checkbox" id="edit_needsFollowUp" ${d.needsFollowUp ? 'checked' : ''} style="width:auto;"> Needs follow-up</label>
                        <label><input type="checkbox" id="edit_needsReminder" ${d.needsReminder ? 'checked' : ''} style="width:auto;"> Needs reminder</label>
                        <div id="editReminderWrap" ${d.needsReminder ? '' : 'hidden'}>${reminderChoiceHTML(d, 'edit_')}</div>
                    </div>
                    <div class="action-buttons">
                        <button type="submit" class="btn btn-primary" id="saveEditBtn"><i class="fas fa-save"></i> Save Changes</button>
                        <button type="button" class="btn btn-secondary" id="cancelEditBtn">Cancel</button>
                    </div>
                </form>
            </div>
        `;
    }

    // Render contacts grid/list
    function renderContactsGrid(contacts) {
        return `
            <div class="contacts-list">
                ${contacts.map(contact => renderContactCard(contact)).join('')}
            </div>
        `;
    }

    // Render individual contact card.
    // Connected people (phone, email or LinkedIn) have the normal solid card; people not
    // yet connected have a dashed card and a small "Want to Connect" tag.
    function renderContactCard(contact) {
        const daysSinceLastContact = getDaysSinceLastContact(contact.lastContactDate);
        const connected = isConnected(contact);
        const layers = [contact.personRole, contact.connectionNote].filter(Boolean).map(esc).join(' · ');
        // A person added by hand (Add a person): show the first line of what was typed
        const notePreview = contact.source === 'quick-note'
            ? (String(contact.notes || '').split('\n').map(l => l.trim()).find(Boolean) || '')
            : '';
        

        const meta = `
                <div class="contact-meta">
                    ${contact.meetingDate ? `
                    <div class="meta-item">
                        <i class="fas fa-calendar"></i>
                        Met: ${esc(formatDate(contact.meetingDate))}
                    </div>` : ''}
                    ${contact.meetingLocation || connected ? `
                    <div class="meta-item">
                        <i class="fas fa-map-marker-alt"></i>
                        ${esc(contact.meetingLocation) || 'Location not specified'}
                    </div>` : ''}
                    ${contact.whereMet ? `
                    <div class="meta-item">
                        <i class="fas fa-location-dot"></i>
                        ${esc(contact.whereMet)}
                    </div>` : ''}
                    ${connected ? `
                    <div class="meta-item">
                        <i class="fas fa-clock"></i>
                        Last contact: ${formatCompactTime(daysSinceLastContact)}
                    </div>` : ''}
                </div>`;
        const links = `
                <div class="contact-links">
                    ${phoneLinks(contact, { stop: true }).join('')}
                    ${emailLinks(contact, { stop: true }).join('')}
                    ${contact.linkedInUrl ? 
                        `<a href="${esc(contact.linkedInUrl)}" target="_blank" class="contact-link" onclick="event.stopPropagation();">
                            <i class="fab fa-linkedin"></i> LinkedIn
                        </a>` : ''
                    }
                    ${contact.meetingLocation ? 
                        `<a href="https://maps.google.com/?q=${encodeURIComponent(contact.meetingLocation)}" 
                           target="_blank" class="contact-link" onclick="event.stopPropagation();">
                            <i class="fas fa-map-marker-alt"></i> Map
                        </a>` : ''
                    }
                </div>`;
        // Leave out empty sections, so a card with only a name and a note has no blank area
        const filled = html => html.replace(/<div class="contact-(?:meta|links)">|<\/div>/g, '').trim() !== '';
        const hasMeta = filled(meta), hasLinks = filled(links);
        return `
            <div class="contact-card ${connected ? 'is-connected' : 'is-not-connected'}${hasMeta || hasLinks ? '' : ' is-compact'}" data-contact-id="${esc(contact.id)}">
                <div class="contact-header">
                    <div>
                        <h3 class="contact-name">${esc(displayName(contact))}</h3>
                        ${contact.company ? `<div class="contact-company">${esc(contact.company)}</div>` : ''}
                        ${contact.role ? `<div class="contact-role">${esc(contact.role)}</div>` : ''}
                        ${layers ? `<div class="contact-connection">${layers}</div>` : ''}
                        ${notePreview ? `<div class="contact-note-preview">${esc(notePreview)}</div>` : ''}
                    </div>
                    <div class="contact-badges">
                        ${connected ? '' : '<span class="connection-tag">Prospect</span>'}
                        ${priorityBadge(contact)}
                    </div>
                </div>
                ${hasMeta ? meta : ''}
                ${hasLinks ? links : ''}
            </div>
        `;
    }

    // Render empty state when no contacts match filters
    function renderEmptyState() {
        return `
            <div class="empty-state">
                <i class="fas fa-users-slash"></i>
                <h3>No contacts found</h3>
                <p>${currentState.searchQuery || Object.values(currentState.filters).some(f => f) ? 
                    'Try adjusting your search or filters.' : 
                    getContactsGroup() === 'not-connected' ? 'No one here yet. Use Add a person to save someone you want to contact later.' :
                    getContactsGroup() === 'connected' ? 'No one with a phone, email or LinkedIn yet.' :
                    'You haven\'t saved any contacts yet. Scan a business card to get started.'
                }</p>
                ${!currentState.searchQuery && !Object.values(currentState.filters).some(f => f) ? 
                    (getContactsGroup() === 'not-connected'
                        // Want to Connect: open the Add a person box on this page
                        ? `<button class="btn btn-primary" id="emptyAddPersonBtn" style="margin-top: 1rem;">
                            <i class="fas fa-user-plus"></i> Add a person
                        </button>`
                        : `<button class="btn btn-primary" id="goToScanBtn" style="margin-top: 1rem;">
                            <i class="fas fa-camera"></i> Go to Scan Page
                        </button>`) : ''
                }
            </div>
        `;
    }

    // Render status message if exists
    function renderStatusMessage() {
        if (!currentState.message) return '';
        
        const { type, text } = currentState.message;
        return `
            <div class="status-message status-${type}">
                <i class="fas fa-${getMessageIcon(type)}"></i>
                <span>${text}</span>
            </div>
        `;
    }

    // Helper functions
    function getFilteredContacts() {
        let contacts = contactStore.getAllContacts();
        
        // Apply search query
        if (currentState.searchQuery) {
            contacts = contactStore.searchContacts(currentState.searchQuery);
        }
        
        // Apply filters if any are set
        const hasFilters = Object.values(currentState.filters).some(f => f);
        if (hasFilters) {
            contacts = contactStore.filterContacts(currentState.filters);
        }

        // The sidebar's Connected / Want to Connect sub-items show one group
        const group = getContactsGroup();
        if (group === 'connected') contacts = contacts.filter(isConnected);
        if (group === 'not-connected') contacts = contacts.filter(c => !isConnected(c));
        
        return sortContacts(contacts);
    }

    // Priority (High, Medium, Low), then most recent last-contact date first
    function sortContacts(list) {
        const rank = c => PRIORITIES.indexOf(priorityOf(c));
        return [...list].sort((a, b) => {
            const byPriority = rank(a) - rank(b);
            if (byPriority !== 0) return byPriority;
            const dateA = a.lastContactDate || '';
            const dateB = b.lastContactDate || '';
            if (dateA !== dateB) return dateA < dateB ? 1 : -1;
            return 0;
        });
    }

    function getMessageIcon(type) {
        switch (type) {
            case 'success': return 'check-circle';
            case 'error': return 'exclamation-circle';
            case 'warning': return 'exclamation-triangle';
            default: return 'info-circle';
        }
    }

    // Format compact time display for contact cards
    // "Last contact" wording on the cards: the shared wording
    const formatCompactTime = formatDaysAgo;

    function showMessage(type, text) {
        currentState.message = { type, text };
        // Auto-clear success messages after 3 seconds
        if (type === 'success') {
            setTimeout(() => {
                currentState.message = null;
                // On a Quick capture person's detail view, only remove the message so
                // text being typed in the name or note box is kept
                const quickNoteName = ownNode && container.contains(ownNode) && container.querySelector('#quickNoteName');
                if (quickNoteName) {
                    container.querySelector('.status-message')?.remove();
                    return;
                }
                // Don't wipe in-progress input in the edit or add form or the follow-up note,
                // and don't redraw if another page (or the sidebar) has replaced this one meanwhile
                if (ownNode && container.contains(ownNode) &&
                    currentState.view !== 'edit' && currentState.view !== 'add' && !currentState.followUpFormOpen &&
                    !currentState.quickNoteOpen) {
                    render();
                }
            }, 3000);
        }
    }

    // Event handlers
    function attachEventListeners() {
        if (currentState.view === 'list') {
            attachListListeners();
        } else if (currentState.view === 'add') {
            attachAddListeners();
        } else if (currentState.view === 'edit') {
            attachEditListeners();
        } else if (currentState.view === 'detail') {
            attachDetailListeners();
        }
    }

    function attachListListeners() {
        // Search input
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', debounce((e) => {
                currentState.searchQuery = e.target.value.trim();
                render();
            }, 300));
        }

        // Filter elements
        const companyFilter = document.getElementById('companyFilter');
        const locationFilter = document.getElementById('locationFilter');
        const eventFilter = document.getElementById('eventFilter');
        const dateFrom = document.getElementById('dateFrom');
        const dateTo = document.getElementById('dateTo');

        // A filter chip's × removes just that filter
        container.querySelectorAll('.filter-chip-remove').forEach(btn => {
            btn.addEventListener('click', () => {
                currentState.filters = { ...currentState.filters, [btn.dataset.filter]: '' };
                render();
            });
        });
        // Filters button: show or hide the other filters
        document.getElementById('toggleFiltersBtn')?.addEventListener('click', () => {
            const open = document.getElementById('toggleFiltersBtn').getAttribute('aria-expanded') === 'true';
            currentState.filtersOpen = !open;
            render();
        });
        // Apply filters button
        const applyFiltersBtn = document.getElementById('applyFiltersBtn');
        if (applyFiltersBtn) {
            applyFiltersBtn.addEventListener('click', applyFilters);
        }

        // Clear filters button
        const clearFiltersBtn = document.getElementById('clearFiltersBtn');
        if (clearFiltersBtn) {
            clearFiltersBtn.addEventListener('click', clearFilters);
        }

        // The one Add a person block: open, save exactly as typed, or cancel
        document.getElementById('quickNoteOpen')?.addEventListener('click', () => {
            currentState.quickNoteOpen = true;
            currentState.message = null;
            render();
            document.getElementById('quickNoteNewName')?.focus();
        });
        // Meeting Date follows the chosen Meeting Event: an empty (or event-filled) date
        // becomes the event's first day; a date typed by hand is never changed
        const qnEvent = document.getElementById('quickNoteEvent');
        const qnDate = document.getElementById('quickNoteDate');
        if (qnEvent && qnDate) {
            let dateManual = false, dateFromEvent = false;
            const hint = () => {
                document.getElementById('quickNoteDateHint').textContent =
                    meetingDateHint(eventStore.getEventById(qnEvent.value), qnDate.value, dateFromEvent);
            };
            qnEvent.addEventListener('change', () => {
                const ev = eventStore.getEventById(qnEvent.value);
                if (ev && (!qnDate.value || !dateManual)) {
                    qnDate.value = ev.startDate;
                    dateFromEvent = true;
                }
                hint();
            });
            qnDate.addEventListener('input', () => {
                dateManual = true;
                dateFromEvent = false;
                hint();
            });
        }
        document.getElementById('quickNoteCancel')?.addEventListener('click', () => {
            currentState.quickNoteOpen = false;   // nothing is saved
            render();
        });
        document.getElementById('quickNoteSave')?.addEventListener('click', () => {
            const name = document.getElementById('quickNoteNewName').value;
            const text = document.getElementById('quickNoteText').value;
            // Both boxes empty: nothing to save
            if (!name.trim() && !text.trim()) {
                document.getElementById('quickNoteNewName').focus();
                return;
            }
            contactStore.addContact({
                name,                     // exactly as typed; empty shows as "Unnamed person"
                priority: document.getElementById('quickNotePriority').value,   // '' when not set
                company: '',
                role: '',
                meetingDate: document.getElementById('quickNoteDate').value,
                meetingEvent: eventStore.getEventById(document.getElementById('quickNoteEvent').value)?.name || '',
                eventId: eventStore.getEventById(document.getElementById('quickNoteEvent').value)?.id || '',
                notes: text,              // exactly as typed, nothing picked out
                followUpHistory: [],
                source: 'quick-note'
            });
            currentState.quickNoteOpen = false;
            showMessage('success', 'Saved.');
            render();
        });

        // Go to scan button (in empty state)
        document.getElementById('emptyAddPersonBtn')?.addEventListener('click', () => {
            currentState.quickNoteOpen = true;
            currentState.message = null;
            render();
            const name = document.getElementById('quickNoteNewName');
            name?.scrollIntoView({ block: 'center' });
            name?.focus();
        });
        const goToScanBtn = document.getElementById('goToScanBtn');
        if (goToScanBtn) {
            goToScanBtn.addEventListener('click', () => {
                if (window.router) {
                    window.router.navigateTo('/scan');
                }
            });
        }

        // Contact cards
        document.querySelectorAll('.contact-card').forEach(card => {
            card.addEventListener('click', (e) => {
                // Don't trigger if click was on a link inside the card
                if (e.target.tagName === 'A' || e.target.closest('a')) {
                    return; // Let the link handle the click
                }
                
                const contactId = card.getAttribute('data-contact-id');
                if (contactId) {
                    currentState.view = 'detail';
                    currentState.followUpFormOpen = false;
                    currentState.selectedContactId = contactId;
                    currentState.message = null;   // a "Saved." from the list is not shown on the person's page
                    render();
                }
            });
        });
    }

    function attachDetailListeners() {
        // Back to list button
        const backToList = document.getElementById('backToList');
        if (backToList) {
            backToList.addEventListener('click', () => {
                currentState.view = 'list';
                currentState.selectedContactId = null;
                render();
            });
        }

        // Record follow-up button
        const recordFollowUpBtn = document.getElementById('recordFollowUpBtn');
        if (recordFollowUpBtn) {
            recordFollowUpBtn.addEventListener('click', () => {
                currentState.followUpFormOpen = true;
                currentState.message = null;
                render();
                const note = document.getElementById('followUpNote');
                if (note) note.focus();
            });
        }

        const saveFollowUpBtn = document.getElementById('saveFollowUpBtn');
        if (saveFollowUpBtn) {
            saveFollowUpBtn.addEventListener('click', recordFollowUp);
        }

        const cancelFollowUpBtn = document.getElementById('cancelFollowUpBtn');
        if (cancelFollowUpBtn) {
            cancelFollowUpBtn.addEventListener('click', () => {
                currentState.followUpFormOpen = false;
                render();
            });
        }

        // Priority selector
        const prioritySelect = document.getElementById('prioritySelect');
        if (prioritySelect) {
            prioritySelect.addEventListener('change', (e) => {
                const updated = contactStore.updateContact(currentState.selectedContactId, { priority: e.target.value });
                if (updated) {
                    showMessage('success', e.target.value ? `Priority set to ${e.target.value}.` : 'Priority cleared.');
                } else {
                    showMessage('error', 'Failed to update priority.');
                }
                render();
            });
        }

        // Quick capture person: a priority change is saved right away, without redrawing,
        // so anything being typed in the name or note box is kept
        document.getElementById('quickNoteDetailPriority')?.addEventListener('change', (e) => {
            const updated = contactStore.updateContact(currentState.selectedContactId, { priority: e.target.value });
            container.querySelector('.status-message')?.remove();
            showMessage(updated ? 'success' : 'error', updated
                ? (e.target.value ? `Priority set to ${e.target.value}.` : 'Priority cleared.')
                : 'Failed to update priority.');
            container.querySelector('.page-header')?.insertAdjacentHTML('afterend', renderStatusMessage());
        });
        // Quick capture person: save the name and the text exactly as typed
        document.getElementById('quickNoteDetailSave')?.addEventListener('click', () => {
            const updated = contactStore.updateContact(currentState.selectedContactId, {
                name: document.getElementById('quickNoteName').value,
                notes: document.getElementById('quickNoteDetailText').value,
                priority: document.getElementById('quickNoteDetailPriority').value
            });
            showMessage(updated ? 'success' : 'error', updated ? 'Saved.' : 'Failed to save. Please try again.');
            render();
        });

        // Status: Needs follow-up and Needs reminder can be switched on and off here
        container.querySelectorAll('.detail-status-switch').forEach(box => {
            box.addEventListener('change', () => {
                const field = box.dataset.field;
                const updated = contactStore.updateContact(currentState.selectedContactId, { [field]: box.checked });
                const label = field === 'needsFollowUp' ? 'Needs follow-up' : 'Needs reminder';
                showMessage(updated ? 'success' : 'error', updated
                    ? `${label} ${box.checked ? 'turned on' : 'turned off'}.` +
                        (field === 'needsReminder' && box.checked ? ' They now appear under Reminders on the Follow-up page.' : '') +
                        (field === 'needsFollowUp' && box.checked ? ' They now appear under To Follow Up.' : '')
                    : 'Failed to update status.');
                render();
            });
        });

        // Reminder choice: saved at once, and the next reminder date is worked out again
        const saveReminder = () => {
            const mode = document.getElementById('detail_reminderMode').value;
            const dateInput = document.getElementById('detail_reminderDate');
            document.getElementById('detail_reminderDateWrap').hidden = mode !== 'date';
            if (mode === 'date' && !dateInput.value) { dateInput.focus(); }
            const updated = contactStore.updateContact(currentState.selectedContactId, { reminderMode: mode, reminderDate: dateInput.value });
            if (updated) document.getElementById('detailReminderNext').innerHTML = nextReminderHTML(updated);
        };
        document.getElementById('detail_reminderMode')?.addEventListener('change', saveReminder);
        document.getElementById('detail_reminderDate')?.addEventListener('change', saveReminder);

        // Edit contact button
        const editContactBtn = document.getElementById('editContactBtn');
        if (editContactBtn) {
            editContactBtn.addEventListener('click', () => {
                currentState.view = 'edit';
                currentState.editDraft = null;
                currentState.editErrors = {};
                currentState.editDuplicate = null;
                currentState.followUpFormOpen = false;
                currentState.message = null;
                render();
            });
        }

        // Business card thumbnail: open the full image over the page; click, Esc or Close ends it
        document.getElementById('cardThumbBtn')?.addEventListener('click', () => {
            const btn = document.getElementById('cardThumbBtn');
            const img = { src: btn.dataset.src, alt: `Business card of ${displayName(contactStore.getContactById(currentState.selectedContactId) || {})}` };
            const viewer = document.createElement('div');
            viewer.className = 'card-lightbox';
            viewer.setAttribute('role', 'dialog');
            viewer.setAttribute('aria-label', 'Business card image');
            viewer.innerHTML = '<button type="button" class="card-lightbox-close">Close</button><img alt="">';
            viewer.querySelector('img').src = img.src;
            viewer.querySelector('img').alt = img.alt;
            const close = () => { viewer.remove(); document.removeEventListener('keydown', onKey); };
            const onKey = e => { if (e.key === 'Escape') close(); };
            viewer.addEventListener('click', close);
            document.addEventListener('keydown', onKey);
            document.body.appendChild(viewer);
            viewer.querySelector('.card-lightbox-close').focus();
        });

        // Delete contact button
        const deleteContactBtn = document.getElementById('deleteContactBtn');
        if (deleteContactBtn) {
            deleteContactBtn.addEventListener('click', deleteContact);
        }
    }

    function saveEdit(draft) {
        const updated = contactStore.updateContact(currentState.selectedContactId, draft);
        currentState.editDraft = null;
        currentState.editErrors = {};
        currentState.editDuplicate = null;
        currentState.view = 'detail';
        if (updated) {
            showMessage('success', `Changes saved for ${esc(displayName(updated))}.`);
        } else {
            showMessage('error', 'Failed to save changes. Please try again.');
        }
        render();
    }

    function attachEditListeners() {
        const leave = () => {
            currentState.view = 'detail';
            currentState.editDraft = null;
            currentState.editErrors = {};
            currentState.editDuplicate = null;
            render();
        };
        document.getElementById('cancelEditBtn')?.addEventListener('click', leave);
        document.getElementById('cancelEditTop')?.addEventListener('click', leave);
        document.getElementById('edit_needsReminder')?.addEventListener('change', e => {
            document.getElementById('editReminderWrap').hidden = !e.target.checked;
        });
        document.getElementById('edit_reminderMode')?.addEventListener('change', e => {
            document.getElementById('edit_reminderDateWrap').hidden = e.target.value !== 'date';
        });
        const form = document.getElementById('editContactForm');
        if (form) {
            wireListField(form, 'phones');
            wireListField(form, 'emails');
        }
        form?.addEventListener('submit', (e) => {
            e.preventDefault();
            const val = id => document.getElementById('edit_' + id).value.trim();
            const draft = {
                name: val('name'),
                company: val('company'),
                role: val('role'),
                phones: readListField(form, 'phones'),
                emails: readListField(form, 'emails'),
                // "linkedin.com/in/alex" (as typed, or as printed on a card) gets https:// added
                linkedInUrl: val('linkedInUrl').replace(/^(https?:\/\/)?((?:www\.)?linkedin\.com\/)/i, (m, scheme, host) => (scheme || 'https://').toLowerCase() + host.toLowerCase()),
                website: val('website'),
                meetingDate: document.getElementById('edit_meetingDate').value,
                meetingLocation: val('meetingLocation'),
                // The chosen event's ID links the person to it; its name is shown on the page
                ...(val('meetingEvent') === 'keep-typed-name'
                    ? { meetingEvent: (currentState.editDraft || contactStore.getContactById(currentState.selectedContactId)).meetingEvent, eventId: '' }
                    : { meetingEvent: eventStore.getEventById(val('meetingEvent'))?.name || '', eventId: eventStore.getEventById(val('meetingEvent'))?.id || '' }),
                priority: document.getElementById('edit_priority').value,
                notes: document.getElementById('edit_notes').value,
                needsFollowUp: document.getElementById('edit_needsFollowUp').checked,
                needsReminder: document.getElementById('edit_needsReminder').checked,
                reminderMode: document.getElementById('edit_reminderMode').value,
                reminderDate: document.getElementById('edit_reminderDate').value
                // The About this person fields are no longer in this form; whatever was
                // saved in them before is left as it is
            };
            const { isValid, errors } = validatePerson(draft);
            if (!isValid) {
                currentState.editDraft = draft;
                currentState.editErrors = errors;
                render();
                return;
            }
            // Warn (not block) when another contact has the same name and company
            const duplicate = contactStore.findDuplicate(draft.name, draft.company, currentState.selectedContactId);
            if (duplicate) {
                currentState.editDraft = draft;
                currentState.editErrors = {};
                currentState.editDuplicate = duplicate;
                render();
                return;
            }
            saveEdit(draft);
        });

        document.getElementById('confirmEditDuplicateBtn')?.addEventListener('click', () => {
            saveEdit(currentState.editDraft);
        });
        document.getElementById('cancelEditDuplicateBtn')?.addEventListener('click', () => {
            // Nothing is saved; the form keeps what was typed
            currentState.editDuplicate = null;
            render();
        });
        // Changing name or company makes the warning stale
        ['edit_name', 'edit_company'].forEach(id => {
            document.getElementById(id)?.addEventListener('input', () => {
                if (!currentState.editDuplicate) return;
                currentState.editDuplicate = null;
                document.getElementById('editDuplicateWarning')?.remove();
                document.getElementById('editDuplicateActions')?.remove();
            });
        });
    }

    function attachAddListeners() {
        const form = document.getElementById('addPersonForm');
        const leave = () => {
            currentState.view = 'list';
            currentState.addDraft = null;
            currentState.addErrors = {};
            currentState.addDuplicate = null;
            render();
        };
        document.getElementById('cancelAddBtn')?.addEventListener('click', leave);
        document.getElementById('cancelAddTop')?.addEventListener('click', leave);
        if (!form) return;

        const readDraft = () => ({
            name: document.getElementById('add_name').value.trim(),
            personRole: document.getElementById('add_personRole').value,
            company: document.getElementById('add_company').value.trim(),
            role: document.getElementById('add_role').value.trim(),
            capturedFrom: currentState.addDraft?.capturedFrom || '',
            connectionNote: document.getElementById('add_connectionNote').value.trim(),
            phones: readListField(form, 'phones'),
            emails: readListField(form, 'emails'),
            linkedInUrl: document.getElementById('add_linkedInUrl').value.trim(),
            ...Object.fromEntries(PERSON_NOTES.map(n => [n.key, document.getElementById('add_' + n.key).value.trim()]))
        });
        // Show which group the person will be in while typing
        const preview = () => {
            const el = document.getElementById('addStatusPreview');
            if (el) el.innerHTML = isConnected(readDraft())
                ? 'This person will be a <span class="connection-status">Contact</span>'
                : 'This person will be a <span class="connection-tag">Prospect</span>';
        };
        wireListField(form, 'phones', preview);
        wireListField(form, 'emails', preview);
        document.getElementById('add_linkedInUrl').addEventListener('input', preview);
        preview();

        const save = (draft) => {
            const { capturedFrom, ...person } = draft;   // the sentence itself is only shown, not saved
            const saved = contactStore.addContact({
                ...person,
                meetingDate: '',
                notes: '',
                followUpHistory: [],
                source: 'manual'
            });
            currentState.addDraft = null;
            currentState.addErrors = {};
            currentState.addDuplicate = null;
            currentState.view = 'detail';
            currentState.selectedContactId = saved.id;
            showMessage('success', `Saved ${esc(displayName(saved))}.`);
            render();
        };

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const draft = readDraft();
            const { isValid, errors } = validatePerson(draft);
            if (!isValid) {
                currentState.addDraft = draft;
                currentState.addErrors = errors;
                render();
                return;
            }
            // Warn (not block) when someone with the same name is already saved
            const duplicate = contactStore.findDuplicate(draft.name, draft.company);
            if (duplicate) {
                currentState.addDraft = draft;
                currentState.addErrors = {};
                currentState.addDuplicate = duplicate;
                render();
                return;
            }
            save(draft);
        });
        document.getElementById('confirmAddDuplicateBtn')?.addEventListener('click', () => save(currentState.addDraft));
        document.getElementById('cancelAddDuplicateBtn')?.addEventListener('click', () => {
            currentState.addDuplicate = null;
            render();
        });
    }

    // Filter functions
    function applyFilters() {
        const companyFilter = document.getElementById('companyFilter');
        const locationFilter = document.getElementById('locationFilter');
        const eventFilter = document.getElementById('eventFilter');
        const dateFrom = document.getElementById('dateFrom');
        const dateTo = document.getElementById('dateTo');

        currentState.filters = {
            company: companyFilter ? companyFilter.value : '',
            meetingLocation: locationFilter ? locationFilter.value : '',
            meetingEvent: eventFilter ? eventFilter.value : '',
            dateFrom: dateFrom ? dateFrom.value : '',
            dateTo: dateTo ? dateTo.value : ''
        };

        render();
    }

    function clearFilters() {
        currentState.searchQuery = '';
        currentState.filters = {
            company: '',
            meetingLocation: '',
            meetingEvent: '',
            dateFrom: '',
            dateTo: ''
        };
        
        showMessage('info', 'Filters cleared.');
        render();
    }

    // Contact actions
    function recordFollowUp() {
        const contact = contactStore.getContactById(currentState.selectedContactId);
        if (!contact) return;

        const noteEl = document.getElementById('followUpNote');
        const updated = contactStore.recordFollowUp(contact.id, noteEl ? noteEl.value : '');
        currentState.followUpFormOpen = false;
        if (updated) {
            showMessage('success', `Follow-up recorded for ${esc(displayName(contact))}. Last contact date updated to today.`);
            render();
        } else {
            showMessage('error', 'Failed to record follow-up. Please try again.');
        }
    }

    // Delete asks first in the app's own dialog (no browser pop-up): a small box in the
    // middle of the screen over a dimmed page, "Delete …? Yes, delete / Cancel".
    // The page itself is not redrawn, so anything being typed is kept.
    function deleteContact() {
        const contact = contactStore.getContactById(currentState.selectedContactId);
        if (!contact) return;
        if (document.getElementById('deleteConfirm')) return;   // already asking

        const who = displayName(contact) + (contact.company ? ` from ${contact.company}` : '');
        const back = document.createElement('div');
        back.className = 'delete-dialog-backdrop';
        back.id = 'deleteConfirm';
        back.innerHTML = `
            <div class="delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="deleteDialogText">
                <p class="delete-dialog-text" id="deleteDialogText"><i class="fas fa-exclamation-triangle"></i> Delete ${esc(who)}?</p>
                <p class="delete-dialog-sub">This cannot be undone.</p>
                <div class="delete-dialog-actions">
                    <button type="button" class="delete-dialog-btn is-cancel" id="cancelDeleteBtn">Cancel</button>
                    <button type="button" class="delete-dialog-btn is-yes" id="confirmDeleteBtn"><i class="fas fa-trash"></i> Yes, delete</button>
                </div>
            </div>`;
        const close = () => {
            back.remove();
            document.removeEventListener('keydown', onKey);
            document.getElementById('deleteContactBtn')?.focus();
        };
        const onKey = e => { if (e.key === 'Escape') close(); };
        back.addEventListener('click', e => { if (e.target === back) close(); });   // click on the dimmed area
        document.addEventListener('keydown', onKey);
        document.body.appendChild(back);
        back.querySelector('#cancelDeleteBtn').addEventListener('click', close);
        back.querySelector('#confirmDeleteBtn').addEventListener('click', () => {
            back.remove();
            document.removeEventListener('keydown', onKey);
            const success = contactStore.deleteContact(contact.id);
            if (success) {
                showMessage('success', `Contact ${esc(displayName(contact))} deleted successfully.`);
                currentState.view = 'list';
                currentState.selectedContactId = null;
            } else {
                showMessage('error', 'Failed to delete contact. Please try again.');
            }
            render();
        });
        back.querySelector('#cancelDeleteBtn').focus();
    }

    // Utility function for debouncing
    function debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    // Initialize the page
    init();
}