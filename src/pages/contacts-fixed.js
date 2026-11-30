// Fixed version of contacts page with full detail view
import { contactStore } from '../data/contacts.js';
import { getDaysSinceLastContact, formatPhoneNumber } from '../utils/extraction.js';

export function renderContactsPage(container) {
    console.log('FIXED renderContactsPage called with detail view');
    
    let currentState = {
        view: 'list', // 'list' or 'detail'
        selectedContactId: null,
        searchQuery: ''
    };

    // Initialize
    function init() {
        render();
    }

    // Main render function
    function render() {
        container.innerHTML = getPageHTML();
        attachEventListeners();
    }

    // Get page HTML based on current state
    function getPageHTML() {
        if (currentState.view === 'detail' && currentState.selectedContactId) {
            return renderContactDetail();
        } else {
            return renderContactsList();
        }
    }

    // Render contacts list view
    function renderContactsList() {
        const contacts = getFilteredContacts();
        
        return `
            <div class="page-header">
                <h1><i class="fas fa-address-book"></i> Contacts</h1>
                <p>Search and filter your business card contacts.</p>
            </div>
            
            <div class="search-filters">
                <h2><i class="fas fa-search"></i> Search</h2>
                
                <div class="filter-row">
                    <div class="filter-group">
                        <label for="searchInput">Search by name or company</label>
                        <input 
                            type="text" 
                            id="searchInput" 
                            placeholder="Type to search..."
                            value="${currentState.searchQuery}"
                        >
                    </div>
                </div>
            </div>
            
            <div class="contacts-list-header">
                <h2><i class="fas fa-list"></i> Contact List</h2>
                <p class="helper-text">${contacts.length} contact(s) found. Click on a contact to view details.
</p>
            </div>
            
            ${contacts.length > 0 ? renderContactsGrid(contacts) : renderEmptyState()}
        `;
    }

    // Render contact detail view
    function renderContactDetail() {
        const contact = contactStore.getContactById(currentState.selectedContactId);
        
        if (!contact) {
            currentState.view = 'list';
            currentState.selectedContactId = null;
            return renderContactsList();
        }
        
        const daysSinceLastContact = getDaysSinceLastContact(contact.lastContactDate);
        
        return `
            <div>
                <div class="back-button" id="backToList">
                    <i class="fas fa-arrow-left"></i> Back to Contacts List
                </div>
                
                <div class="page-header">
                    <h1><i class="fas fa-user-circle"></i> ${contact.name} <span class="lang-label">${contact.name}</span></h1>
                    <p>Contact details and original business card image.</p>
                </div>
                
                <div class="contact-detail">
                    <div>
                        <div class="detail-section">
                            <h3><i class="fas fa-info-circle"></i> Contact Information</h3>
                            
                            <div class="detail-field">
                                <div class="detail-label">Name</div>
                                <div class="detail-value">${contact.name}</div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Company</div>
                                <div class="detail-value">${contact.company}</div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Role/Title</div>
                                <div class="detail-value">${contact.role}</div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Phone</div>
                                <div class="detail-value">${formatPhoneNumber(contact.phone) || 'Not provided'}</div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Email</div>
                                <div class="detail-value">
                                    ${contact.email ? 
                                        `<a href="mailto:${contact.email}" class="contact-link">
                                            <i class="fas fa-envelope"></i> ${contact.email}
                                        </a>` : 
                                        'Not provided'
                                    }
                                </div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">LinkedIn Profile</div>
                                <div class="detail-value">
                                    ${contact.linkedInUrl ? 
                                        `<a href="${contact.linkedInUrl}" target="_blank" class="contact-link">
                                            <i class="fab fa-linkedin"></i> View LinkedIn Profile
                                        </a>` : 
                                        'Not provided'
                                    }
                                </div>
                            </div>
                        </div>
                        
                        <div class="detail-section">
                            <h3><i class="fas fa-calendar-alt"></i> Meeting Details</h3>
                            
                            <div class="detail-field">
                                <div class="detail-label">Meeting Date</div>
                                <div class="detail-value date-display">${contact.meetingDate}</div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Meeting Location</div>
                                <div class="detail-value">
                                    ${contact.meetingLocation ? 
                                        `<a href="https://maps.google.com/?q=${encodeURIComponent(contact.meetingLocation)}" 
                                           target="_blank" class="map-link">
                                            <i class="fas fa-map-marker-alt"></i> ${contact.meetingLocation}
                                        </a>` : 
                                        'Not provided'
                                    }
                                </div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Meeting Event</div>
                                <div class="detail-value">${contact.meetingEvent || 'Not specified'}</div>
                            </div>
                        </div>
                        
                        <div class="detail-section">
                            <h3><i class="fas fa-bell"></i> Follow-up Information</h3>
                            
                            <div class="detail-field">
                                <div class="detail-label">Last Contact Date</div>
                                <div class="detail-value date-display">${contact.lastContactDate}</div>
                                <div class="helper-text">
                                    ${daysSinceLastContact === 0 ? 'Contacted today' : 
                                      daysSinceLastContact === 1 ? 'Contacted yesterday' : 
                                      `Contacted ${daysSinceLastContact} days ago`}
                                </div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Priority</div>
                                <div class="detail-value">
                                    <span class="priority-badge priority-${contact.priority.toLowerCase()}">
                                        ${contact.priority}
                                    </span>
                                </div>
                            </div>
                            
                            <div class="detail-field">
                                <div class="detail-label">Status</div>
                                <div class="detail-value">
                                    ${contact.needsFollowUp ? 
                                        `<span class="status-indicator needs-followup">
                                            <i class="fas fa-flag"></i> Needs follow-up
                                        </span>` : ''}
                                    ${contact.needsReminder ? 
                                        `<span class="status-indicator needs-reminder">
                                            <i class="fas fa-bell"></i> Needs reminder
                                        </span>` : ''}
                                </div>
                            </div>
                        </div>
                        
                        ${contact.notes ? `
                            <div class="detail-section">
                                <h3><i class="fas fa-sticky-note"></i> Notes</h3>
                                <div class="detail-value" style="white-space: pre-wrap;">${contact.notes}</div>
                            </div>
                        ` : ''}
                        
                        <div class="action-buttons">
                            <button class="btn btn-success" id="recordFollowUpBtn">
                                <i class="fas fa-check-circle"></i> Record Follow-up
                            </button>
                            <button class="btn btn-secondary" id="editContactBtn">
                                <i class="fas fa-edit"></i> Edit Contact
                            </button>
                        </div>
                    </div>
                    
                    <div class="card-image-container">
                        <h3><i class="fas fa-id-card"></i> Original Business Card</h3>
                        ${contact.cardImage ? 
                            `<img src="${contact.cardImage}" alt="Business card of ${contact.name}" class="card-image-preview">` :
                            `<div class="empty-state">
                                <i class="fas fa-image"></i>
                                <p>No card image available</p>
                            </div>`
                        }
                        <p class="helper-text" style="margin-top: 1rem;">
                            This is the original scanned business card image.
                        </p>
                    </div>
                </div>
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

    // Render individual contact card
    function renderContactCard(contact) {
        const daysSinceLastContact = getDaysSinceLastContact(contact.lastContactDate);
        
        return `
            <div class="contact-card" data-contact-id="${contact.id}">
                <div class="contact-header">
                    <div>
                        <h3 class="contact-name">${contact.name}</h3>
                        <div class="contact-company">${contact.company}</div>
                        <div class="contact-role">${contact.role}</div>
                    </div>
                    <div>
                        <span class="priority-badge priority-${contact.priority.toLowerCase()}">
                            ${contact.priority}
                        </span>
                    </div>
                </div>
                
                <div class="contact-meta">
                    <div class="meta-item">
                        <i class="fas fa-calendar"></i>
                        Met: ${contact.meetingDate}
                    </div>
                    <div class="meta-item">
                        <i class="fas fa-map-marker-alt"></i>
                        ${contact.meetingLocation || 'Location not specified'}
                    </div>
                    <div class="meta-item">
                        <i class="fas fa-clock"></i>
                        Last contact: ${daysSinceLastContact}d ago
                    </div>
                </div>
                
                <div class="contact-links">
                    ${contact.email ? 
                        `<a href="mailto:${contact.email}" class="contact-link" onclick="event.stopPropagation();">
                            <i class="fas fa-envelope"></i> Email
                        </a>` : ''
                    }
                    ${contact.linkedInUrl ? 
                        `<a href="${contact.linkedInUrl}" target="_blank" class="contact-link" onclick="event.stopPropagation();">
                            <i class="fab fa-linkedin"></i> LinkedIn
                        </a>` : ''
                    }
                    ${contact.meetingLocation ? 
                        `<a href="https://maps.google.com/?q=${encodeURIComponent(contact.meetingLocation)}" 
                           target="_blank" class="contact-link" onclick="event.stopPropagation();">
                            <i class="fas fa-map-marker-alt"></i> Map
                        </a>` : ''
                    }
                </div>
            </div>
        `;
    }

    // Render empty state when no contacts match filters
    function renderEmptyState() {
        return `
            <div class="empty-state">
                <i class="fas fa-users-slash"></i>
                <h3>No contacts found</h3>
                <p>${currentState.searchQuery ? 
                    'Try adjusting your search.' : 
                    'You haven\'t saved any contacts yet.'
                }</p>
            </div>
        `;
    }

    // Helper functions
    function getFilteredContacts() {
        let contacts = contactStore.getAllContacts();
        
        // Apply search query
        if (currentState.searchQuery) {
            const searchTerm = currentState.searchQuery.toLowerCase();
            contacts = contacts.filter(contact => 
                contact.name.toLowerCase().includes(searchTerm) ||
                contact.company.toLowerCase().includes(searchTerm) ||
                contact.role.toLowerCase().includes(searchTerm) ||
                contact.email.toLowerCase().includes(searchTerm)
            );
        }
        
        return contacts;
    }

    // Event handlers
    function attachEventListeners() {
        if (currentState.view === 'list') {
            attachListListeners();
        } else if (currentState.view === 'detail') {
            attachDetailListeners();
        }
    }

    function attachListListeners() {
        // Search input
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                currentState.searchQuery = e.target.value.trim();
                render();
            });
        }

        // Contact cards
        document.querySelectorAll('.contact-card').forEach(card => {
            card.addEventListener('click', (e) => {
                const contactId = card.getAttribute('data-contact-id');
                if (contactId) {
                    currentState.view = 'detail';
                    currentState.selectedContactId = contactId;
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
                const contact = contactStore.getContactById(currentState.selectedContactId);
                if (!contact) return;

                const today = new Date().toISOString().split('T')[0];
                const updated = contactStore.updateContact(contact.id, { lastContactDate: today });
                if (updated) {
                    // Re-render to show updated date
                    render();
                }
            });
        }

        // Edit contact button
        const editContactBtn = document.getElementById('editContactBtn');
        if (editContactBtn) {
            editContactBtn.addEventListener('click', () => {
                alert('Edit functionality will be implemented in a later stage.');
            });
        }
    }

    // Initialize the page
    init();
}