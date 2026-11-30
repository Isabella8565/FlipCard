// Events page: create events and see them listed. Clicking an event opens it (name,
// place, dates) with one line about the people met there; that line opens Contacts
// filtered to the event. The people themselves are not listed here.
import { eventStore, validateEvent, contactIsAtEvent } from '../data/events.js';
import { contactStore } from '../data/contacts.js';
import { setContactsGroup } from '../components/navigation.js';
import { formatDate } from '../utils/date-format.js';

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function renderEventsPage(container) {
    let state = { draft: { name: '', place: '', startDate: '', endDate: '' }, errors: {}, message: null, openEventId: null, formOpen: false, renaming: false };

    function render() {
        const open = state.openEventId && eventStore.getEventById(state.openEventId);
        if (state.openEventId && !open) state.openEventId = null;
        container.innerHTML = open ? eventHtml(open) : html();
        if (open) attachEvent(open); else attach();
    }

    // People linked to this event (by its ID; older contacts by the exact name)
    function peopleAt(event) {
        return contactStore.getAllContacts().filter(c => contactIsAtEvent(c, event));
    }
    function summaryLine(event) {
        const people = peopleAt(event);
        if (!people.length) return '';
        const due = people.filter(c => c.needsFollowUp === true).length;
        const met = people.length === 1 ? 'You met 1 person at this event' : `You met ${people.length} people at this event`;
        return `${met}, ${due} still ${due === 1 ? 'needs' : 'need'} follow-up.`;
    }

    // One event: its name, place and dates, then one line about the people met there
    function eventHtml(e) {
        const line = summaryLine(e);
        return `
            <div class="back-button" id="backToEvents"><i class="fas fa-arrow-left"></i> Back</div>
            <div class="page-header event-title-row">
                ${state.renaming ? `
                <form id="renameEventForm" class="rename-event-form" novalidate>
                    <input type="text" id="renameEventInput" value="${esc(e.name)}" aria-label="Event name">
                    <button type="submit" class="btn btn-primary" id="saveRenameBtn">Save</button>
                    <button type="button" class="btn btn-secondary" id="cancelRenameBtn">Cancel</button>
                </form>` : `
                <h1><i class="fas fa-calendar-check"></i> ${esc(e.name)}</h1>
                <button type="button" class="btn btn-secondary" id="renameEventBtn"><i class="fas fa-pen"></i> Rename</button>`}
            </div>
            ${state.message ? `<div class="status-message status-${state.message.type}"><i class="fas fa-${state.message.type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i><span>${esc(state.message.text)}</span></div>` : ''}
            <div class="detail-section event-detail">
                <div class="detail-field">
                    <div class="detail-label">Place</div>
                    <div class="detail-value">
                        <a href="https://maps.google.com/?q=${encodeURIComponent(e.place)}" target="_blank" rel="noopener" class="map-link">
                            <i class="fas fa-map-marker-alt"></i> ${esc(e.place)}
                        </a>
                    </div>
                </div>
                <div class="detail-field">
                    <div class="detail-label">Start date</div>
                    <div class="detail-value"><span class="date-display">${esc(formatDate(e.startDate))}</span></div>
                </div>
                <div class="detail-field">
                    <div class="detail-label">End date</div>
                    <div class="detail-value"><span class="date-display">${esc(formatDate(e.endDate))}</span></div>
                </div>
            </div>
            ${line
                ? `<button type="button" class="event-people-line" id="eventPeopleLink">${esc(line)} <i class="fas fa-arrow-right"></i></button>`
                : '<p class="event-people-line is-empty" id="eventPeopleNone">No contacts at this event yet.</p>'}
        `;
    }

    function attachEvent(e) {
        document.getElementById('backToEvents')?.addEventListener('click', () => {
            state.openEventId = null;
            state.renaming = false;
            state.message = null;
            render();
        });
        // Rename: the people linked to the event stay linked, and their Meeting Event
        // shows the new name
        document.getElementById('renameEventBtn')?.addEventListener('click', () => {
            state.renaming = true;
            state.message = null;
            render();
            const input = document.getElementById('renameEventInput');
            input?.focus();
            input?.select();
        });
        document.getElementById('cancelRenameBtn')?.addEventListener('click', () => {
            state.renaming = false;
            render();
        });
        document.getElementById('renameEventForm')?.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const name = document.getElementById('renameEventInput').value.trim();
            if (!name) {
                state.message = { type: 'error', text: 'Event name is required' };
                render();
                return;
            }
            const linked = peopleAt(e);   // found before the name changes
            eventStore.renameEvent(e.id, name);
            linked.forEach(c => contactStore.updateContact(c.id, { eventId: e.id, meetingEvent: name }));
            state.renaming = false;
            state.message = { type: 'success', text: `Event renamed to "${name}".` };
            render();
        });
        document.getElementById('eventPeopleLink')?.addEventListener('click', () => {
            // Open Contacts with everyone, filtered to this event's Meeting Event
            sessionStorage.setItem('contacts-filter-event', e.name);
            setContactsGroup('');
            if (window.router) window.router.navigateTo('/contacts');
        });
    }

    function field(id, label, type = 'text', placeholder = '') {
        const err = state.errors[id];
        return `
            <div class="form-group">
                <label for="event_${id}">${label}</label>
                <input type="${type}" id="event_${id}" value="${esc(state.draft[id])}" placeholder="${esc(placeholder)}" class="${err ? 'error' : ''}">
                ${err ? `<div class="error-message" style="color: #e74c3c; font-size: 0.85rem; margin-top: 0.25rem;">${esc(err)}</div>` : ''}
            </div>`;
    }

    // Events list (version A): a small one-line title with "+ Create Event" on the right,
    // the events right below it; the Create Event form opens only from that button
    function html() {
        const events = eventStore.getAllEvents();
        return `
            <div class="events-head">
                <h1><i class="fas fa-calendar-check"></i> Events</h1>
                ${state.formOpen ? '' : '<button type="button" class="btn btn-secondary" id="openCreateEventBtn">+ Create Event</button>'}
            </div>
            ${state.message ? `<div class="status-message status-${state.message.type}"><i class="fas fa-${state.message.type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i><span>${esc(state.message.text)}</span></div>` : ''}
            ${state.formOpen ? `
            <div class="form-section events-create">
                <h2><i class="fas fa-plus-circle"></i> Create Event</h2>
                <form id="eventForm" novalidate>
                    <div class="form-grid">
                        ${field('name', 'Event name', 'text', 'e.g. SLAS 2025')}
                        ${field('place', 'Place', 'text', 'e.g. Boston')}
                        ${field('startDate', 'Start date', 'date')}
                        ${field('endDate', 'End date', 'date')}
                    </div>
                    <div class="button-group">
                        ${state.duplicateEvent ? `
                        <div class="status-message status-warning" id="eventDuplicateWarning" role="alert" style="flex-basis: 100%;">
                            <i class="fas fa-exclamation-triangle"></i>
                            <span><strong>This event already exists.</strong> An event called "${esc(state.duplicateEvent.name)}" is already saved
                                (${esc(formatDate(state.duplicateEvent.startDate))} → ${esc(formatDate(state.duplicateEvent.endDate))}, ${esc(state.duplicateEvent.place)}). Save another one anyway?</span>
                        </div>
                        <button type="button" class="btn btn-success" id="confirmEventDuplicateBtn"><i class="fas fa-save"></i> Save anyway</button>
                        <button type="button" class="btn btn-secondary" id="cancelEventDuplicateBtn">Cancel</button>
                        ` : `
                        <button type="submit" class="btn btn-primary" id="createEventBtn"><i class="fas fa-save"></i> Create Event</button>
                        <button type="button" class="btn btn-secondary" id="cancelCreateEventBtn">Cancel</button>`}
                    </div>
                </form>
            </div>` : ''}
            ${events.length === 0 ? `
                <div class="empty-state"><i class="fas fa-calendar-times"></i><h3>No events yet</h3></div>
            ` : `
                <div class="contacts-list" id="eventsList">
                    ${events.map(e => `
                        <div class="contact-card event-card" data-event-id="${esc(e.id)}" tabindex="0" role="button" aria-label="Open ${esc(e.name)}">
                            <h3 class="contact-name">${esc(e.name)}</h3>
                            <div class="contact-meta">
                                <div class="meta-item"><i class="fas fa-calendar"></i> ${esc(formatDate(e.startDate))} → ${esc(formatDate(e.endDate))}</div>
                                <div class="meta-item">
                                    <a href="https://maps.google.com/?q=${encodeURIComponent(e.place)}" target="_blank" rel="noopener" class="map-link">
                                        <i class="fas fa-map-marker-alt"></i> ${esc(e.place)}
                                    </a>
                                </div>
                            </div>
                            <p class="event-card-people">${esc(summaryLine(e) || 'No contacts at this event yet.')}</p>
                        </div>
                    `).join('')}
                </div>
            `}
        `;
    }

    function attach() {
        // Clicking an event (but not its map link) opens it
        container.querySelectorAll('.event-card[data-event-id]').forEach(card => {
            const open = () => { state.openEventId = card.dataset.eventId; state.message = null; render(); };
            card.addEventListener('click', ev => { if (!ev.target.closest('a')) open(); });
            card.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target === card) open(); });
        });
        document.getElementById('openCreateEventBtn')?.addEventListener('click', () => {
            state.formOpen = true;
            state.message = null;
            render();
            document.getElementById('event_name')?.focus();
        });
        document.getElementById('cancelCreateEventBtn')?.addEventListener('click', () => {
            state = { ...state, formOpen: false, draft: { name: '', place: '', startDate: '', endDate: '' }, errors: {}, message: null };
            render();
        });
        const form = document.getElementById('eventForm');
        if (!form) return;
        // The browser's date picker opens on the field's current value (or today if empty).
        // Copying the start date into an empty end date makes the end-date calendar open
        // on the start date's month. The user can still change it.
        const startInput = document.getElementById('event_startDate');
        const endInput = document.getElementById('event_endDate');
        startInput.addEventListener('change', () => {
            if (!startInput.value) {
                endInput.removeAttribute('min');
                return;
            }
            endInput.min = startInput.value;
            if (!endInput.value || endInput.value < startInput.value) {
                endInput.value = startInput.value;
            }
        });

        document.getElementById('confirmEventDuplicateBtn')?.addEventListener('click', () => {
            state.duplicateEvent = null;
            state.duplicateConfirmed = true;
            form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true }));
        });
        document.getElementById('cancelEventDuplicateBtn')?.addEventListener('click', () => {
            state.duplicateEvent = null;   // nothing is saved; the form stays as typed
            render();
        });
        // Changing the name makes the warning stale
        document.getElementById('event_name')?.addEventListener('input', () => {
            if (!state.duplicateEvent) return;
            const val = id => document.getElementById('event_' + id).value;
            state.draft = { name: val('name'), place: val('place'), startDate: val('startDate'), endDate: val('endDate') };
            state.duplicateEvent = null;
            render();
            const input = document.getElementById('event_name');
            input?.focus();
            input?.setSelectionRange(input.value.length, input.value.length);
        });
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const val = id => document.getElementById('event_' + id).value;
            state.draft = { name: val('name'), place: val('place'), startDate: val('startDate'), endDate: val('endDate') };
            const { isValid, errors } = validateEvent(state.draft);
            if (!isValid) {
                state.errors = errors;
                state.message = { type: 'error', text: 'Please fix the errors below.' };
                render();
                return;
            }
            // Same name as an existing event: warn, and let the user save anyway or cancel
            const norm = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
            const same = eventStore.getAllEvents().find(ev => norm(ev.name) === norm(state.draft.name));
            if (same && !state.duplicateConfirmed) {
                state.errors = {};
                state.message = null;
                state.duplicateEvent = same;
                render();
                return;
            }
            state.duplicateConfirmed = false;
            const created = eventStore.addEvent(state.draft);
            state = { draft: { name: '', place: '', startDate: '', endDate: '' }, errors: {}, message: { type: 'success', text: `Event "${created.name}" created.` }, openEventId: null, formOpen: false };
            render();
        });
    }

    render();
}
