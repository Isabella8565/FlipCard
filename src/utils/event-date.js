// Meeting Date that follows the chosen Meeting Event (used when scanning a card and
// when adding a person by hand).
//
// An event is a date range. Choosing an event fills an empty (or not hand-entered)
// Meeting Date with the event's first day; a date the user typed is never changed.
// The hint under the date explains which of the two happened.

import { formatDate } from './date-format.js';

// "2025-11-21" -> "Nov 21, 2025", the same format as everywhere else
export function shortDate(iso) {
    return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? formatDate(iso) : '';
}

function range(event) {
    return `${shortDate(event.startDate)} to ${shortDate(event.endDate)}`;
}

// event: the chosen event (or null); date: the Meeting Date (YYYY-MM-DD);
// fromEvent: true when the date was filled in from the event, not typed by hand
export function meetingDateHint(event, date, fromEvent) {
    if (!event) return '';
    if (fromEvent && date === event.startDate) {
        return `${event.name} is ${range(event)}, default is the first day, tap to change.`;
    }
    if (!date) return `This event is ${range(event)}.`;
    return `This event is ${range(event)}, you entered ${shortDate(date)}.`;
}
