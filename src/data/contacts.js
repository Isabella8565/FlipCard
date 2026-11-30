// Contact data storage and management

// Sample demo contacts (invented cards as per requirements)
const DEMO_CONTACTS = [
    {
        id: '1',
        name: 'Dr. Sarah Johnson',
        company: 'PharmaTech Inc.',
        role: 'Senior Product Manager',
        phone: '+1 (555) 123-4567',
        email: 'sarah.johnson@pharmatech.example',
        linkedInUrl: 'https://linkedin.com/in/sarahjohnson-pharmatech',
        meetingDate: '2025-11-09',
        meetingLocation: 'Boston Convention Center',
        meetingEvent: 'SLAS 2025',
        priority: 'High',
        needsFollowUp: true,
        needsReminder: true,
        lastContactDate: '2025-11-09',
        cardImage: 'public/demo-cards/card-pharmatech.svg',
        notes: 'Met at SLAS exhibition booth. Discussed new drug delivery systems.',
        followUpHistory: [],
        createdAt: new Date().toISOString()
    },
    {
        id: '2',
        name: 'Markus Schmidt',
        company: 'BioLab Equipment GmbH',
        role: 'Sales Director, Europe',
        phone: '+49 30 555 0123',
        email: 'markus.schmidt@biolab-equipment.example',
        linkedInUrl: 'https://linkedin.com/in/markusschmidt-biolab',
        meetingDate: '2025-10-15',
        meetingLocation: 'Berlin',
        meetingEvent: 'European Biotech Summit',
        priority: 'Medium',
        needsFollowUp: false,
        needsReminder: true,
        lastContactDate: '2025-10-15',
        cardImage: 'public/demo-cards/card-biolab.svg',
        notes: 'Equipment supplier for lab automation. Follow up in 2 months.',
        followUpHistory: [],
        createdAt: new Date().toISOString()
    },
    {
        id: '3',
        name: 'Alex Chen',
        company: 'MediCare Innovations',
        role: 'Chief Technology Officer',
        phone: '+1 (555) 987-6543',
        email: 'alex.chen@medicare-innovations.example',
        linkedInUrl: 'https://linkedin.com/in/alexchen-medi',
        meetingDate: '2025-09-22',
        meetingLocation: 'San Francisco',
        meetingEvent: 'HealthTech Conference',
        priority: 'Low',
        needsFollowUp: true,
        needsReminder: false,
        lastContactDate: '2023-11-01', // 425 days ago for testing
        cardImage: 'public/demo-cards/card-medicare.svg',
        notes: 'Interesting discussion about AI in healthcare diagnostics.',
        followUpHistory: [],
        createdAt: new Date().toISOString()
    },
    // Invented demo Prospect (no phone, email or LinkedIn yet), met at the invented demo
    // event "Northbridge Lab Expo 2025" (see src/data/events.js)
    {
        id: '4',
        name: 'Elena Marsh',
        company: 'Larkspur Analytics',
        role: 'Research Coordinator',
        phones: [],
        emails: [],
        linkedInUrl: '',
        meetingDate: '2025-11-13',
        meetingLocation: 'Harbor Hall, Rotterdam',
        meetingEvent: 'Northbridge Lab Expo 2025',
        eventId: 'demo-event-1',
        priority: 'Medium',
        needsFollowUp: false,
        needsReminder: false,
        lastContactDate: '2025-11-13',
        notes: 'Stopped by the booth after the panel. Interested in sample tracking; wants a short demo next month.',
        followUpHistory: [],
        createdAt: new Date().toISOString()
    }
];

// Invented replacement identities (fictional people, companies, phones and emails)
const REPLACEMENT_IDENTITIES = [
    { name: 'Amara Okafor', company: 'Kestrel BioSystems Ltd.', role: 'Head of Partnerships', phone: '+44 20 7946 0101', email: 'amara.okafor@kestrel-bio.example' },
    { name: 'Hiroshi Tanaka', company: 'Sakura Lab Robotics KK', role: 'Automation Engineer', phone: '+81 3 5550 0102', email: 'hiroshi.tanaka@sakura-lab.example' },
    { name: 'Lucía Fernández', company: 'Andes Diagnostics S.A.', role: 'Regional Sales Manager', phone: '+34 91 555 0103', email: 'lucia.fernandez@andes-dx.example' },
    { name: 'Priya Raman', company: 'Lotus Genomics Pvt. Ltd.', role: 'Research Director', phone: '+91 80 5550 0104', email: 'priya.raman@lotus-genomics.example' },
    { name: 'Ingrid Solberg', company: 'NordVita Medical AB', role: 'Clinical Operations Lead', phone: '+46 8 555 0105', email: 'ingrid.solberg@nordvita.example' },
    { name: 'Kwame Mensah', company: 'Harmattan Health Systems', role: 'Chief Operating Officer', phone: '+233 30 555 0106', email: 'kwame.mensah@harmattan-health.example' },
    { name: 'Elena Petrova', company: 'Baltic Reagents OÜ', role: 'Procurement Manager', phone: '+372 555 0107', email: 'elena.petrova@baltic-reagents.example' },
    { name: 'Tariq Haddad', company: 'Cedar Biotech FZ-LLC', role: 'Business Development Director', phone: '+971 4 555 0108', email: 'tariq.haddad@cedar-biotech.example' },
    { name: 'Mei-Ling Zhou', company: 'Jade River Instruments Co.', role: 'Product Specialist', phone: '+886 2 5550 0109', email: 'meiling.zhou@jade-river.example' },
    { name: 'Mateus Oliveira', company: 'Tupã Pharma Ltda.', role: 'Quality Assurance Manager', phone: '+55 11 5550 0110', email: 'mateus.oliveira@tupa-pharma.example' }
];

// The demo card's intentional typo "Jonshon" counts as the same person as "Johnson"
const normalizeName = name => String(name || '').trim().toLowerCase().replace('jonshon', 'johnson');

// One-time cleanup: give every contact a unique name. The first contact with a name
// keeps it (an exact "Dr. Sarah Johnson" wins over a misspelled copy); later ones get
// a fictional identity. The original data is backed up before anything is changed.
function dedupeContactNames(list) {
    if (localStorage.getItem('business-card-names-deduped')) return list;
    const keeper = new Map(); // normalized name -> contact that keeps it
    list.forEach(c => {
        const key = normalizeName(c.name);
        const current = keeper.get(key);
        const isCorrectSpelling = !String(c.name).toLowerCase().includes('jonshon');
        const currentCorrect = current && !String(current.name).toLowerCase().includes('jonshon');
        if (!current || (isCorrectSpelling && !currentCorrect)) keeper.set(key, c);
    });
    const used = new Set(list.map(c => normalizeName(c.name)));
    const unused = REPLACEMENT_IDENTITIES.filter(i => !used.has(normalizeName(i.name)));
    let changed = false;
    const result = list.map(c => {
        if (!normalizeName(c.name)) return c;                 // people saved without a name are left alone
        if (keeper.get(normalizeName(c.name)) === c) return c;
        let identity = unused.shift();
        if (!identity) {
            const n = list.indexOf(c) + 1;
            identity = { name: `Contact ${n} (renamed)`, company: `Invented Co. ${n}`, role: 'Contact', phone: '', email: '' };
        }
        used.add(normalizeName(identity.name));
        changed = true;
        return { ...c, ...identity, phones: [identity.phone].filter(Boolean), emails: [identity.email].filter(Boolean), linkedInUrl: '' };
    });
    if (changed) {
        localStorage.setItem('business-card-contacts-backup-before-dedupe', JSON.stringify(list));
        localStorage.setItem('business-card-contacts', JSON.stringify(result));
    }
    localStorage.setItem('business-card-names-deduped', '1');
    return result;
}
// Demo card images live in public/demo-cards (older saved data pointed at demo-cards/)
const fixCardPath = c => (c.cardImage && c.cardImage.startsWith('demo-cards/'))
    ? { ...c, cardImage: 'public/' + c.cardImage }
    : c;

// A contact can have several phones and emails: `phones` and `emails` are the lists.
// `phone` and `email` are kept as the first item of each list, so code that only needs
// one value (and contacts saved before lists existed) keep working.
const cleanList = list => {
    const seen = new Set();
    return (Array.isArray(list) ? list : [])
        .map(v => String(v ?? '').trim())
        .filter(v => v && !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()));
};
function withContactLists(c) {
    const phones = cleanList(Array.isArray(c.phones) ? c.phones : [c.phone]);
    const emails = cleanList(Array.isArray(c.emails) ? c.emails : [c.email]);
    return { ...c, phones, emails, phone: phones[0] || '', email: emails[0] || '' };
}

export const getPhones = c => withContactLists(c).phones;
export const getEmails = c => withContactLists(c).emails;

// Layer 1 of a person's classification: their role, one of these (or not set)
export const PERSON_ROLES = ['Client', 'Vendor', 'Investor', 'Partner', 'Peer', 'Other'];

// Layer 3: a person is Connected once they have a phone, an email or a LinkedIn profile.
// Without any of these they are Not yet connected (for example someone you only heard
// give a talk). Worked out from the contact details, so it updates by itself.
export function isConnected(c) {
    return getPhones(c).length > 0 || getEmails(c).length > 0 || String(c.linkedInUrl || '').trim() !== '';
}

// Initialize storage
let contacts = dedupeContactNames(JSON.parse(localStorage.getItem('business-card-contacts')) || DEMO_CONTACTS)
    .map(fixCardPath)
    .map(withContactLists);

// Save contacts to localStorage
function saveContacts() {
    localStorage.setItem('business-card-contacts', JSON.stringify(contacts));
}

// Contact operations
export const contactStore = {
    // Get all contacts
    getAllContacts() {
        return [...contacts];
    },
    
    // Get contact by ID
    getContactById(id) {
        return contacts.find(contact => contact.id === id);
    },
    
    // Add new contact
    addContact(contactData) {
        const newContact = withContactLists({
            id: Date.now().toString(),
            createdAt: new Date().toISOString(),
            lastContactDate: contactData.meetingDate || new Date().toISOString().split('T')[0],
            ...contactData
        });
        
        contacts.push(newContact);
        saveContacts();
        return newContact;
    },
    
    // Update contact
    updateContact(id, updates) {
        const index = contacts.findIndex(contact => contact.id === id);
        if (index !== -1) {
            const merged = { ...contacts[index], ...updates };
            // An update that only sets the single phone/email replaces the first list item
            if ('phone' in updates && !('phones' in updates)) merged.phones = [updates.phone, ...getPhones(contacts[index]).slice(1)];
            if ('email' in updates && !('emails' in updates)) merged.emails = [updates.email, ...getEmails(contacts[index]).slice(1)];
            contacts[index] = withContactLists(merged);
            saveContacts();
            return contacts[index];
        }
        return null;
    },
    
    // Delete contact
    deleteContact(id) {
        const index = contacts.findIndex(contact => contact.id === id);
        if (index !== -1) {
            contacts.splice(index, 1);
            saveContacts();
            return true;
        }
        return false;
    },
    
    // Find an existing contact with the same name and company (ignores case and spacing).
    // Pass excludeId to skip the contact being edited.
    findDuplicate(name, company, excludeId = null) {
        const norm = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
        // Leading titles (Dr., Mr., Ms., Mrs., Prof.) don't count; "Drew" is not "Dr."
        const normName = v => {
            const full = norm(v);
            const bare = full.replace(/^(?:(?:dr|mr|ms|mrs|prof)(?:\.\s*|\s+))+/, '');
            return bare || full;
        };
        // A person saved without a name is never a duplicate of another unnamed person
        if (!normName(name)) return null;
        return contacts.find(c => c.id !== excludeId && normName(c.name) === normName(name) && norm(c.company) === norm(company)) || null;
    },
    // Search contacts
    searchContacts(query) {
        const searchTerm = query.toLowerCase();
        return contacts.filter(contact => 
            (contact.name || '').toLowerCase().includes(searchTerm) ||
            (contact.company || '').toLowerCase().includes(searchTerm) ||
            (contact.role || '').toLowerCase().includes(searchTerm) ||
            getEmails(contact).some(e => e.toLowerCase().includes(searchTerm))
        );
    },
    
    // Filter contacts with Stage 3 filters
    filterContacts(filters) {
        return contacts.filter(contact => {
            if (filters.company && contact.company !== filters.company) return false;
            if (filters.priority && contact.priority !== filters.priority) return false;
            if (filters.needsFollowUp && !contact.needsFollowUp) return false;
            if (filters.needsReminder && !contact.needsReminder) return false;
            if (filters.meetingLocation && contact.meetingLocation !== filters.meetingLocation) return false;
            if (filters.meetingEvent && contact.meetingEvent !== filters.meetingEvent) return false;
            
            // Date range filtering
            if (filters.dateFrom && contact.meetingDate < filters.dateFrom) return false;
            if (filters.dateTo && contact.meetingDate > filters.dateTo) return false;
            
            return true;
        });
    },
    
    // Get unique companies for filters
    getUniqueCompanies() {
        const companies = contacts.map(contact => contact.company).filter(Boolean);
        return [...new Set(companies)].sort();
    },
    
    // Get unique meeting locations for filters
    getUniqueMeetingLocations() {
        const locations = contacts.map(contact => contact.meetingLocation).filter(loc => loc);
        return [...new Set(locations)].sort();
    },
    
    // Get unique meeting events for filters
    getUniqueMeetingEvents() {
        const events = contacts.map(contact => contact.meetingEvent).filter(event => event);
        return [...new Set(events)].sort();
    },
    
    // Record follow-up (update lastContactDate, clear needsFollowUp flag, and add note)
    recordFollowUp(contactId, note = '') {
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; // local date
        const contact = this.getContactById(contactId);
        if (!contact) return null;
        
        // Only notes are added to history; drop older empty entries
        const trimmed = (note || '').trim();
        const followUpHistory = (contact.followUpHistory || []).filter(e => e.note && e.note.trim());
        if (trimmed) {
            followUpHistory.unshift({
                date: today,
                note: trimmed,
                id: Date.now().toString()
            });
        }
        return this.updateContact(contactId, { 
            lastContactDate: today,
            needsFollowUp: false, // Clear the flag when recording follow-up
            followUpHistory: followUpHistory.slice(0, 50) // Keep last 50 entries
        });
    },
    // Clear all contacts (for testing)
    clearAll() {
        contacts = [];
        saveContacts();
    },
    
    // Reset to demo data
    resetToDemo() {
        contacts = DEMO_CONTACTS.map(withContactLists);
        saveContacts();
    }
};