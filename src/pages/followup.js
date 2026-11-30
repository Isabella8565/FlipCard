// Follow-up page, in two parts:
//   To Follow Up (top, full width): only people with Needs follow-up turned on, as large
//     cards sorted by priority (High, Medium, Low), then longest since last contact.
//   Over 90 days (very bottom): one small muted line with a Show / Hide link that opens
//     a short list of people not contacted for over 90 days. People already in
//     To Follow Up are not repeated there, so the two lists never mix.
import { contactStore } from '../data/contacts.js';
import { getDaysSinceLastContact, needsFollowUp, formatDaysAgo } from '../utils/extraction.js';
import { formatDate } from '../utils/date-format.js';
import { nextReminderDate, reminderStatus } from '../utils/reminders.js';

const PRIORITIES = ['High', 'Medium', 'Low'];

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// A person saved without a name shows as "Unnamed person", the same as in Contacts
const displayName = c => String(c.name || '').trim() || 'Unnamed person';

function priorityOf(contact) {
    return PRIORITIES.includes(contact.priority) ? contact.priority : 'Medium';
}

// "Last contact" wording: the shared wording
const timeAgo = lastContactDate => formatDaysAgo(getDaysSinceLastContact(lastContactDate));

// Priority first (High, Medium, Low); within a priority, longest since contact first
// (oldest last-contact date on top)
function byPriorityThenOldest(a, b) {
    const byPriority = PRIORITIES.indexOf(priorityOf(a)) - PRIORITIES.indexOf(priorityOf(b));
    if (byPriority !== 0) return byPriority;
    const dateA = a.lastContactDate || '';
    const dateB = b.lastContactDate || '';
    if (dateA === dateB) return 0;
    return dateA < dateB ? -1 : 1;
}

export function renderFollowUpPage(container) {
    let currentState = {
        recordingId: null,   // contact whose note form is open
        over90Open: false,   // the Over 90 days list is shown
        message: null
    };

    function init() {
        render();
    }

    function render() {
        container.innerHTML = getPageHTML();
        attachEventListeners();
    }

    function getPageHTML() {
        return `
            <div class="page-header">
                <h1><i class="fas fa-bell"></i> Follow-up</h1>
            </div>
            
            ${renderStatusMessage()}
            ${renderToFollowUp()}
            ${renderReminders()}
            ${renderOver90()}
        `;
    }

    // ---------- To Follow Up ----------
    function getToFollowUp() {
        return contactStore.getAllContacts().filter(c => c.needsFollowUp === true).sort(byPriorityThenOldest);
    }

    function renderToFollowUp() {
        const people = getToFollowUp();
        return `
            <section class="fu-main" id="toFollowUp">
                <h2><i class="fas fa-flag"></i> To Follow Up <span class="fu-count">${people.length}</span></h2>
                ${people.length
                    ? `<div class="fu-cards">${people.map(renderCard).join('')}</div>`
                    : '<p class="helper-text fu-empty">No one needs a follow-up right now. Turn on Needs follow-up for a person to see them here.</p>'}
            </section>
        `;
    }

    function lastContactText(contact) {
        if (!contact.lastContactDate) return 'Never contacted';
        return `${timeAgo(contact.lastContactDate)}
            <span class="fu-date date-display">${esc(formatDate(contact.lastContactDate))}</span>`;
    }

    function renderCard(contact) {
        const p = priorityOf(contact);
        return `
            <article class="fu-card" data-contact-id="${esc(contact.id)}">
                <div class="fu-card-main">
                    <div class="fu-card-name">
                        <h3>${esc(displayName(contact))}</h3>
                        <span class="priority-badge priority-${p.toLowerCase()}">${p}</span>
                    </div>
                    <div class="fu-card-company">${contact.company ? esc(contact.company) : '<span class="fu-muted">No company</span>'}</div>
                    <div class="fu-card-last"><span class="fu-label">Last contact</span> ${lastContactText(contact)}</div>
                </div>
                <div class="fu-card-actions">
                    <button class="btn btn-success record-followup-btn" data-id="${esc(contact.id)}">
                        <i class="fas fa-check-circle"></i> Record follow-up
                    </button>
                </div>
                ${currentState.recordingId === contact.id ? `
                <div class="fu-record">
                    <div class="form-group">
                        <label for="followUpNote">Follow-up note for ${esc(displayName(contact))} (optional)</label>
                        <textarea id="followUpNote" placeholder="What happened in this follow-up? Leave empty to just update the date."></textarea>
                    </div>
                    <div class="action-buttons-small">
                        <button class="btn btn-success btn-small" id="saveFollowUpBtn"><i class="fas fa-check"></i> Save Follow-up</button>
                        <button class="btn btn-secondary btn-small" id="cancelFollowUpBtn">Cancel</button>
                    </div>
                </div>` : ''}
            </article>
        `;
    }

    // ---------- Reminders: everyone with "Needs reminder" turned on ----------
    // The switch has no e-mail, notification or calendar behind it; this list is what it does.
    function renderReminders() {
        // Next reminder date for each person; overdue first, then due soonest (no date chosen: last)
        const people = contactStore.getAllContacts().filter(c => c.needsReminder === true)
            .map(c => ({ c, next: nextReminderDate(c) }))
            .sort((a, b) => (a.next || '9999') < (b.next || '9999') ? -1 : (a.next || '9999') > (b.next || '9999') ? 1 : byPriorityThenOldest(a.c, b.c));
        return `
            <section class="fu-reminders" id="reminders">
                <h2><i class="fas fa-bell"></i> Reminders <span class="fu-count">${people.length}</span></h2>
                ${people.length ? `
                <ul class="fu-reminder-list">
                    ${people.map(({ c, next }) => { const st = reminderStatus(next); return `
                        <li class="fu-reminder-item" data-contact-id="${esc(c.id)}" tabindex="0">
                            <span class="fu-reminder-name">${esc(displayName(c))}</span>
                            ${c.company ? `<span>${esc(c.company)}</span>` : ''}
                            <span class="fu-reminder-when">Next reminder ${next ? esc(formatDate(next)) : '(choose a date)'}</span>
                            <span class="reminder-status is-${st.kind}">${esc(st.text)}</span>
                        </li>`; }).join('')}
                </ul>` : '<p class="helper-text">No reminders. Turn on Needs reminder for a person to see them here.</p>'}
            </section>
        `;
    }

    // ---------- Over 90 days: one small muted line at the very bottom ----------
    function getOver90() {
        return contactStore.getAllContacts()
            .filter(c => c.needsFollowUp !== true && c.lastContactDate && needsFollowUp(c.lastContactDate))
            .sort(byPriorityThenOldest);
    }

    function renderOver90() {
        const people = getOver90();
        if (!people.length) return '';
        const n = people.length;
        const text = n === 1
            ? "1 person hasn't been contacted for over 90 days"
            : `${n} people haven't been contacted for over 90 days`;
        return `
            <section class="fu-over90" id="over90">
                <p class="fu-over90-line">
                    ${text} — <button type="button" class="fu-over90-toggle" id="over90Toggle"
                        aria-expanded="${currentState.over90Open}" aria-controls="over90List">${currentState.over90Open ? 'Hide' : 'Show'}</button>
                </p>
                ${currentState.over90Open ? `
                <ul class="fu-over90-list" id="over90List">
                    ${people.map(c => `
                        <li class="fu-over90-item" data-contact-id="${esc(c.id)}" tabindex="0">
                            <span class="fu-over90-name">${esc(displayName(c))}</span>
                            ${c.company ? `<span>${esc(c.company)}</span>` : ''}
                            <span>${getDaysSinceLastContact(c.lastContactDate)} days</span>
                        </li>`).join('')}
                </ul>` : ''}
            </section>
        `;
    }

    function renderStatusMessage() {
        if (!currentState.message) return '';
        const { type, text } = currentState.message;
        return `
            <div class="status-message status-${type}">
                <i class="fas fa-${getMessageIcon(type)}"></i>
                <span>${esc(text)}</span>
            </div>
        `;
    }

    function getMessageIcon(type) {
        switch (type) {
            case 'success': return 'check-circle';
            case 'error': return 'exclamation-circle';
            case 'warning': return 'exclamation-triangle';
            default: return 'info-circle';
        }
    }

    function showMessage(type, text) {
        currentState.message = { type, text };
        // Auto-clear success messages after 3 seconds
        if (type === 'success') {
            setTimeout(() => {
                currentState.message = null;
                // Don't wipe a note that is being typed, or redraw a page that was left
                if (!currentState.recordingId && container.querySelector('#toFollowUp')) render();
            }, 3000);
        }
    }

    function attachEventListeners() {
        // Record follow-up: opens a note form inside the card
        container.querySelectorAll('.record-followup-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                currentState.recordingId = btn.getAttribute('data-id');
                currentState.message = null;
                render();
                document.getElementById('followUpNote')?.focus();
            });
        });
        document.getElementById('saveFollowUpBtn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            recordFollowUp(currentState.recordingId);
        });
        document.getElementById('cancelFollowUpBtn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            currentState.recordingId = null;
            render();
        });

        // Clicking a card (not its controls) opens the contact
        container.querySelectorAll('.fu-card').forEach(card => {
            card.addEventListener('click', (e) => {
                if (e.target.closest('button, select, input, label, textarea, .fu-record')) return;
                viewContact(card.getAttribute('data-contact-id'));
            });
        });

        // Over 90 days: Show / Hide, and open a person from the list
        document.getElementById('over90Toggle')?.addEventListener('click', () => {
            currentState.over90Open = !currentState.over90Open;
            render();
        });
        container.querySelectorAll('.fu-reminder-item').forEach(item => {
            const open = () => viewContact(item.getAttribute('data-contact-id'));
            item.addEventListener('click', open);
            item.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
        });
        container.querySelectorAll('.fu-over90-item').forEach(item => {
            const open = () => viewContact(item.getAttribute('data-contact-id'));
            item.addEventListener('click', open);
            item.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
        });
    }

    // Same behavior as the Contacts detail view: optional note goes to the history
    // with today's date; an empty note adds no entry. Date and flag update either way.
    function recordFollowUp(contactId) {
        const contact = contactStore.getContactById(contactId);
        if (!contact) return;

        const noteEl = document.getElementById('followUpNote');
        const updated = contactStore.recordFollowUp(contactId, noteEl ? noteEl.value : '');
        currentState.recordingId = null;

        if (updated) {
            showMessage('success', `Follow-up recorded for ${displayName(contact)}. Last contact date updated to today.`);
        } else {
            showMessage('error', 'Failed to record follow-up. Please try again.');
        }
        render();
    }

    function viewContact(contactId) {
        // The Contacts page opens this contact's detail view on load
        sessionStorage.setItem('open-contact-id', contactId);
        if (window.router) {
            window.router.navigateTo('/contacts');
        }
    }

    init();
}
