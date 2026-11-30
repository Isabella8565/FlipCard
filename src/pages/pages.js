// Page rendering functions
import { renderScanPage as renderScanPageV2 } from './scan.js';
import { renderContactsPage as renderContactsPageV3 } from './contacts.js';
import { renderFollowUpPage as renderFollowUpPageV4 } from './followup.js';
import { renderEventsPage as renderEventsPageV5 } from './events.js';

// Events page - Stage 5 implementation
export function renderEventsPage(container) {
    renderEventsPageV5(container);
}

// Scan page - using Stage 2 implementation
export function renderScanPage(container) {
    renderScanPageV2(container);
}

// Contacts page - using Stage 3 implementation
export function renderContactsPage(container) {
    console.log('renderContactsPage called - Stage 3 implementation');
    try {
        renderContactsPageV3(container);
    } catch (error) {
        console.error('Error in contacts page:', error);
        container.innerHTML = `
            <div style="color: red; padding: 20px;">
                <h2>Contacts Page Error</h2>
                <p>${error.message}</p>
                <p>Please check browser console.</p>
            </div>
        `;
    }
}

// Follow-up page - using Stage 4 implementation
export function renderFollowUpPage(container) {
    console.log('renderFollowUpPage called - Stage 4 implementation');
    try {
        renderFollowUpPageV4(container);
    } catch (error) {
        console.error('Error in follow-up page:', error);
        container.innerHTML = `
            <div style="color: red; padding: 20px;">
                <h2>Follow-up Page Error</h2>
                <p>${error.message}</p>
                <p>Please check browser console.</p>
            </div>
        `;
    }
}