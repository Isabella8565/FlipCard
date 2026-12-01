// Demo cards, validation and date helpers
// (Text recognition itself is in ocr.js)

// The person printed on each invented demo card, used to skip people already saved
// Invented people, different from the demo contacts, so a first scan saves normally
const DEMO_CARD_PEOPLE = {
    pharmaceutical: { name: 'Clara Bennett', company: 'Harbor Point Analytics' },
    equipment: { name: 'Samuel Okoro', company: 'Greenfield Instruments Ltd.' },
    exhibition: { name: 'Lena Hoffmann', company: 'Bluestone Bio AG' }
};
// The 3 invented demo cards, used in turn
// Card images for the 3 demo cards (served from the project root)
export const DEMO_CARD_IMAGES = {
    pharmaceutical: 'public/demo-cards/demo-harborpoint.svg',
    equipment: 'public/demo-cards/demo-greenfield.svg',
    exhibition: 'public/demo-cards/demo-bluestone.svg'
};

export const DEMO_CARD_ORDER = ['pharmaceutical', 'equipment', 'exhibition'];

const sameDemoPerson = (name, company, demo) =>
    String(name || '').trim().toLowerCase().replace('jonshon', 'johnson') === demo.name.toLowerCase() &&
    String(company || '').trim().toLowerCase() === demo.company.toLowerCase();

// Choose the next demo card. Cards rotate on every scan, and a card whose person
// is already saved is skipped, so scanning again never repeats the same contact.
// If all 3 are already saved, the rotation continues and the save-time duplicate
// check warns instead.
export function pickDemoCard(existingContacts = []) {
    const total = DEMO_CARD_ORDER.length;
    const start = (parseInt(localStorage.getItem('demo-card-index'), 10) || 0) % total;
    let chosen = start;
    for (let i = 0; i < total; i++) {
        const index = (start + i) % total;
        const demo = DEMO_CARD_PEOPLE[DEMO_CARD_ORDER[index]];
        if (!existingContacts.some(c => sameDemoPerson(c.name, c.company, demo))) {
            chosen = index;
            break;
        }
    }
    localStorage.setItem('demo-card-index', String((chosen + 1) % total));
    return DEMO_CARD_ORDER[chosen];
}

// Validate email format
export function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Validate LinkedIn URL format
export function isValidLinkedInUrl(url) {
    if (!url) return true; // Empty is okay
    const linkedInRegex = /^https?:\/\/(www\.)?linkedin\.com\/in\/[a-zA-Z0-9\-_]+/;
    return linkedInRegex.test(url);
}

// Format phone number for display
export function formatPhoneNumber(phone) {
    if (!phone) return '';
    // Simple formatting - in a real app you'd use a library like libphonenumber
    return phone.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
}

// Read image file and create data URL
export function readImageFile(file) {
    return new Promise((resolve, reject) => {
        if (!file.type.match('image.*')) {
            reject(new Error('File is not an image'));
            return;
        }
        
        const reader = new FileReader();
        
        reader.onload = (event) => {
            resolve({
                dataUrl: event.target.result,
                fileName: file.name,
                fileSize: file.size,
                fileType: file.type
            });
        };
        
        reader.onerror = () => {
            reject(new Error('Failed to read image file'));
        };
        
        reader.readAsDataURL(file);
    });
}

// Calculate days since last contact
// Whole calendar days between the saved date (YYYY-MM-DD) and today, both taken as local
// dates, so a date 3 days ago is always "3 days ago" whatever the time of day or time zone
export function getDaysSinceLastContact(lastContactDate) {
    if (!lastContactDate) return 0;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(lastContactDate));
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const lastContact = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(lastContactDate);
    if (!m) lastContact.setHours(0, 0, 0, 0);
    // Math.round keeps whole days across daylight-saving changes
    return Math.abs(Math.round((today - lastContact) / (1000 * 60 * 60 * 24)));
}

// Check if contact needs follow-up (> 90 days)
export function needsFollowUp(lastContactDate) {
    return getDaysSinceLastContact(lastContactDate) > 90;
}

// Format time since last contact according to requirements
// The one wording for "how long ago", used by the contact cards, the detail page's
// Follow-up box and the Follow-up page: today, 1 day ago, 2 days ago, 1 month ago,
// 2 months ago, 1 year ago, 2 years ago (a month past its half rounds up).
export function formatDaysAgo(days) {
    const unit = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    if (days === 0) return 'today';
    if (days < 30) return `${unit(days, 'day')} ago`;
    if (days < 365) {
        const months = Math.floor(days / 30) + (days % 30 > 15 ? 1 : 0);
        return `${unit(months, 'month')} ago`;
    }
    const years = Math.floor(days / 365);
    const months = Math.floor((days % 365) / 30);
    if (months === 0) return `${unit(years, 'year')} ago`;
    if (months >= 12) return `${unit(years + 1, 'year')} ago`;
    return `${unit(years, 'year')} ${unit(months, 'month')} ago`;
}

// The same wording for a date, for example "Contacted 1 month ago"
export function formatTimeSinceLastContact(lastContactDate) {
    if (!lastContactDate) return 'Never contacted';
    return `Contacted ${formatDaysAgo(getDaysSinceLastContact(lastContactDate))}`;
}

// Get detailed time breakdown for display
export function getDetailedTimeSince(lastContactDate) {
    if (!lastContactDate) return { days: 0, months: 0, years: 0 };
    
    const days = getDaysSinceLastContact(lastContactDate);
    const years = Math.floor(days / 365);
    const remainingDays = days % 365;
    const months = Math.floor(remainingDays / 30);
    
    return { days, months, years };
}

// Generate unique ID
export function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Validate contact data
export function validateContact(contactData) {
    const errors = {};
    
    if (!contactData.name?.trim()) {
        errors.name = 'Name is required';
    }
    
    if (!contactData.company?.trim()) {
        errors.company = 'Company is required';
    }
    
    // Every email in the list must be valid (contacts can have several)
    const emails = Array.isArray(contactData.emails) ? contactData.emails : [contactData.email];
    const badEmails = emails.filter(e => e && !isValidEmail(String(e).trim()));
    if (badEmails.length) {
        errors.emails = `Please enter a valid email address: ${badEmails.join(', ')}`;
        errors.email = errors.emails;
    }
    
    if (contactData.linkedInUrl && !isValidLinkedInUrl(contactData.linkedInUrl)) {
        errors.linkedInUrl = 'Please enter a valid LinkedIn profile URL';
    }
    
    if (!contactData.meetingDate) {
        errors.meetingDate = 'Meeting date is required';
    }
    
    return {
        isValid: Object.keys(errors).length === 0,
        errors
    };
}