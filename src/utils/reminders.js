// When to remind about a person with "Needs reminder" on.
// Each person chooses one of these (stored as reminderMode; reminderDate for "date"):
//   '1week'  every 1 week    -> next reminder = last contact + 7 days
//   '2weeks' every 2 weeks   -> next reminder = last contact + 14 days   (the default)
//   '1month' every 1 month   -> next reminder = last contact + 1 calendar month
//   'date'   on a set date   -> next reminder = that date, until it is changed
// The next date is always worked out from the saved data, so recording a follow-up
// (which moves the last contact date) or changing the choice updates it at once.

export const REMINDER_MODES = [
    { value: '1week', label: 'Every 1 week' },
    { value: '2weeks', label: 'Every 2 weeks' },
    { value: '1month', label: 'Every 1 month' },
    { value: 'date', label: 'On a specific date' }
];
export const DEFAULT_REMINDER_MODE = '2weeks';

const pad = n => String(n).padStart(2, '0');
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = iso => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
export const todayISO = () => toISO(new Date());

export function reminderModeOf(contact) {
    return REMINDER_MODES.some(m => m.value === contact.reminderMode) ? contact.reminderMode : DEFAULT_REMINDER_MODE;
}

// Next reminder date as YYYY-MM-DD ('' when "on a date" has no date chosen yet)
export function nextReminderDate(contact) {
    const mode = reminderModeOf(contact);
    if (mode === 'date') return fromISO(contact.reminderDate) ? contact.reminderDate.slice(0, 10) : '';
    const base = fromISO(contact.lastContactDate) || fromISO(todayISO());
    if (mode === '1month') {
        const day = base.getDate();
        const next = new Date(base.getFullYear(), base.getMonth() + 1, 1);
        const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
        next.setDate(Math.min(day, lastDay));   // Jan 31 + 1 month -> Feb 28/29
        return toISO(next);
    }
    const next = new Date(base);
    next.setDate(next.getDate() + (mode === '1week' ? 7 : 14));
    return toISO(next);
}

// Whole days from today to the date (negative when it has passed)
export function daysUntil(iso) {
    const d = fromISO(iso), t = fromISO(todayISO());
    return d ? Math.round((d - t) / 86400000) : null;
}

// "Due today", "Due in 3 days", "Overdue by 2 days" (or "No date chosen")
export function reminderStatus(iso) {
    const n = daysUntil(iso);
    if (n === null) return { text: 'No date chosen', kind: 'none' };
    const days = k => `${k} day${k === 1 ? '' : 's'}`;
    if (n === 0) return { text: 'Due today', kind: 'today' };
    if (n > 0) return { text: `Due in ${days(n)}`, kind: 'soon' };
    return { text: `Overdue by ${days(-n)}`, kind: 'overdue' };
}
