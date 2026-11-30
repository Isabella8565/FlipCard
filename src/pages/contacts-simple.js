// Simple test version of contacts page
export function renderContactsPageSimple(container) {
    console.log('renderContactsPageSimple called');
    
    // Just show a simple message to test
    container.innerHTML = `
        <div class="page-header">
            <h1><i class="fas fa-address-book"></i> Contacts TEST</h1>
            <p>This is a test version of the contacts page.</p>
        </div>
        
        <div class="search-filters">
            <h2>Search & Filter</h2>
            <input type="text" placeholder="Search...">
        </div>
        
        <div class="contacts-list">
            <div class="contact-card">
                <h3>Test Contact</h3>
                <p>Test Company</p>
            </div>
        </div>
    `;
}