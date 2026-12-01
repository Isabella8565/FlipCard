// Event storage: events the user creates (name, place, start/end dates)
const STORAGE_KEY = 'business-card-events';

import { daysAgo } from './demo-dates.js';
// Invented demo events, shown until the user has saved events of their own.
// BioTech Summit and ChemExpo move with the day the app is first opened; Northbridge Lab Expo
// is the event used in the demo video, on fixed dates, with nobody met there yet.
const DEMO_EVENTS = [
    { id: 'demo-event-biotech', name: 'BioTech Summit', place: 'Riverside Congress Center, Basel', startDate: daysAgo(8), endDate: daysAgo(6), createdAt: new Date().toISOString() },
    { id: 'demo-event-chemexpo', name: 'ChemExpo', place: 'Westpark Hall, Lyon', startDate: daysAgo(20), endDate: daysAgo(18), createdAt: new Date().toISOString() },
    { id: 'demo-event-1', name: 'Northbridge Lab Expo', place: 'Harbor Hall, Rotterdam', startDate: '2026-11-23', endDate: '2026-11-25', createdAt: new Date().toISOString() }
];
let events = JSON.parse(localStorage.getItem(STORAGE_KEY)) || DEMO_EVENTS.map(e => ({ ...e }));

function saveEvents() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
}

export function validateEvent(data) {
    const errors = {};
    if (!data.name?.trim()) errors.name = 'Event name is required';
    if (!data.place?.trim()) errors.place = 'Place is required';
    if (!data.startDate) errors.startDate = 'Start date is required';
    if (!data.endDate) errors.endDate = 'End date is required';
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
        errors.endDate = 'End date must be on or after the start date';
    }
    return { isValid: Object.keys(errors).length === 0, errors };
}

// A contact belongs to an event through the event's ID (saved when the event is chosen
// on Scan, Add a person or Edit Contact). Older contacts saved before IDs were used are
// matched by the exact event name instead.
export function contactIsAtEvent(contact, event) {
    if (!contact || !event) return false;
    if (contact.eventId) return contact.eventId === event.id;
    return !!contact.meetingEvent && contact.meetingEvent === event.name;
}

export const eventStore = {
    getAllEvents() {
        // Newest first
        return [...events].sort((a, b) => (a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0));
    },

    getEventById(id) {
        return events.find(e => e.id === id) || null;
    },

    addEvent({ name, place, startDate, endDate }) {
        const event = {
            id: Date.now().toString(),
            name: name.trim(),
            place: place.trim(),
            startDate,
            endDate,
            createdAt: new Date().toISOString()
        };
        events.push(event);
        saveEvents();
        return event;
    },

    // Rename an event; returns the updated event (or null)
    renameEvent(id, name) {
        const event = events.find(e => e.id === id);
        const trimmed = String(name || '').trim();
        if (!event || !trimmed) return null;
        event.name = trimmed;
        saveEvents();
        return event;
    },
    // The event whose date range (start and end included) contains the date.
    // If several overlap, the one that started most recently wins.
    suggestEventForDate(date) {
        if (!date) return null;
        const matches = events.filter(e => e.startDate <= date && date <= e.endDate);
        if (matches.length === 0) return null;
        return matches.sort((a, b) => (a.startDate < b.startDate ? 1 : -1))[0];
    }
};
