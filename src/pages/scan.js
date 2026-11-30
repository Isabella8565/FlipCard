// Scan page implementation for Stage 2
import { readImageFile, validateContact, pickDemoCard, DEMO_CARD_IMAGES } from '../utils/extraction.js';
import { recognizeCard, parseCardText } from '../utils/ocr.js';
import { renderListField, wireListField } from '../components/list-field.js';
import { rolodexLoader } from '../components/rolodex-loader.js';
import { contactStore, getPhones, getEmails } from '../data/contacts.js';
import { eventStore } from '../data/events.js';
import { meetingDateHint } from '../utils/event-date.js';
import { formatDate } from '../utils/date-format.js';

export function renderScanPage(container) {
    let currentState = {
        step: 'upload', // 'upload', 'extracting', 'review', 'saved'
        imageData: null,
        extractionResult: null,
        formData: {},
        errors: {},
        isLoading: false,
        eventManual: false, // true once the user picks an event themselves
        locationAuto: false, // true while the location was filled from an event
        dateManual: false,   // true once the user types a Meeting Date (never overwritten then)
        dateFromEvent: false, // true while the Meeting Date is the chosen event's first day
        message: null
    };

    // Render the page
    function render() {
        container.innerHTML = getPageHTML();
        attachEventListeners();
        updateUI();
    }

    // Get page HTML based on current state
    function getPageHTML() {
        return `
            <div class="page-header scan-header">
                <h1><i class="fas fa-camera"></i> Scan a Business Card</h1>
            </div>
            
            <div class="page-content">
                ${renderStatusMessage()}
                ${renderCurrentStep()}
            </div>
        `;
    }

    // Render status message if exists
    function renderStatusMessage() {
        if (!currentState.message) return '';
        
        const { type, text } = currentState.message;
        // A small reminder in plain small text, not a box
        if (type === 'hint') return `<p class="scan-reminder"><i class="fas fa-info-circle"></i> ${text}</p>`;
        return `
            <div class="status-message status-${type}">
                <i class="fas fa-${getMessageIcon(type)}"></i>
                <span>${text}</span>
            </div>
        `;
    }

    // Render current step based on state
    function renderCurrentStep() {
        switch (currentState.step) {
            case 'upload':
                return renderUploadStep();
            case 'extracting':
                return renderExtractingStep();
            case 'review':
                return renderReviewStep();
            case 'saved':
                return renderSavedStep();
            default:
                return renderUploadStep();
        }
    }

    // Step 1: Upload
    function renderUploadStep() {
        return `
            <div class="form-section">
                <h2><i class="fas fa-upload"></i> Upload Business Card</h2>
                
                <div class="upload-area" id="uploadArea">
                    <i class="fas fa-cloud-upload-alt"></i>
                    <p>Drag and drop a business card image here</p>
                    <p class="upload-hint">or click to browse files (JPG, PNG, SVG)</p>
                    <p class="upload-hint">Supported formats: JPG, PNG, SVG up to 5MB</p>
                </div>
                
                <input type="file" id="fileInput" accept="image/*" style="display: none;">
                
                ${currentState.imageData ? renderImagePreview() : ''}
                
                <div class="button-group">
                    <button class="btn btn-secondary" id="demoBtn" ${currentState.isLoading ? 'disabled' : ''}>
                        <i class="fas fa-vial"></i> Try Demo Card
                    </button>
                </div>
                
                <div class="helper-text">
                    <i class="fas fa-info-circle"></i> The system will extract eight fields: name, company, role, phone, email, LinkedIn URL, website, and meeting date.
                </div>
                ${firstScanNote()}
            </div>
        `;
    }
    // Shown until the text-recognition engine has been downloaded once in this browser.
    // The engine is only downloaded when a scan starts, never when a page opens.
    function firstScanNote() {
        if (localStorage.getItem('flipcard-ocr-downloaded')) return '';
        return `<p class="first-scan-note" id="firstScanNote"><i class="fas fa-download"></i>
            The first scan downloads the text-recognition engine (about 7 MB), so it can take a few seconds. Later scans are faster.</p>`;
    }

    // Step 2: Extracting
    function renderExtractingStep() {
        return `
            <div class="form-section" style="text-align: center;">
                <h2 class="recognizing-title">${rolodexLoader()} Recognizing...</h2>
                <div class="placeholder-section">
                    ${rolodexLoader('big')}
                    <h2>Reading the text on your card</h2>
                    <p>OCR runs in this browser. The photo is not uploaded anywhere.</p>
                    ${firstScanNote()}
                    <div style="margin-top: 2rem;">
                        <div style="display: inline-block; width: 260px; height: 8px; background: #eee; border-radius: 4px; overflow: hidden;">
                            <div id="ocrProgressBar" style="width: 0%; height: 100%; background: #3498db; transition: width 0.2s;"></div>
                        </div>
                        <p class="helper-text" id="ocrProgressText">Starting... The first scan also loads the OCR engine (about 7 MB).</p>
                    </div>
                </div>
                ${renderImagePreview()}
            </div>
        `;
    }

    // Live progress from Tesseract, without re-rendering the page
    function showOcrProgress({ status, progress }) {
        const bar = document.getElementById('ocrProgressBar');
        const label = document.getElementById('ocrProgressText');
        const pct = Math.round((progress || 0) * 100);
        const reading = status === 'recognizing text';
        if (bar) bar.style.width = (reading ? pct : pct * 0.3) + '%';
        if (label) label.textContent = reading ? `Recognizing text... ${pct}%` : `${status || 'Working'}...`;
    }

    // What OCR read, shown above the form so wrong characters are easy to spot
    function renderOcrResult(part = 'all') {
        const ocr = currentState.ocr;
        if (!ocr) return '';
        if (part === 'text') return `
            <details style="margin: 1rem 0;" id="ocrRawText">
                <summary>Text read from the card</summary>
                <pre style="white-space: pre-wrap; background: #f7f7f7; padding: 0.75rem; border-radius: 4px;">${escapeHtml(ocr.text || '(no text found)')}</pre>
            </details>`;
        const labels = { name: 'Name', company: 'Company', role: 'Role', phones: 'Phone', emails: 'Email', linkedInUrl: 'LinkedIn' };
        const missing = Object.keys(labels).filter(k => Array.isArray(ocr.fields[k]) ? !ocr.fields[k].length : !ocr.fields[k]).map(k => labels[k]);
        const counts = [
            ocr.fields.phones?.length > 1 ? `${ocr.fields.phones.length} phones` : '',
            ocr.fields.emails?.length > 1 ? `${ocr.fields.emails.length} emails` : ''
        ].filter(Boolean);
        return `
            <div class="status-message status-${missing.length ? 'warning' : 'info'}" id="ocrSummary">
                <i class="fas fa-${missing.length ? 'exclamation-triangle' : 'info-circle'}"></i>
                <span>
                    OCR confidence: ${ocr.confidence === null ? 'unknown' : Math.round(ocr.confidence) + '%'}.
                    ${missing.length ? `Not found on the card: ${escapeHtml(missing.join(', '))}. Please fill them in.` : 'All six card fields were found. Check them for wrong characters.'}
                    ${counts.length ? `Found ${escapeHtml(counts.join(' and '))}.` : ''}
                    Meeting date ${ocr.dateFromCard ? 'was read from the card' : 'is set to today'}.
                </span>
            </div>
            ${part === 'summary' ? '' : `<details style="margin: 1rem 0;" id="ocrRawText">
                <summary>Text read from the card</summary>
                <pre style="white-space: pre-wrap; background: #f7f7f7; padding: 0.75rem; border-radius: 4px;">${escapeHtml(ocr.text || '(no text found)')}</pre>
            </details>`}
        `;
    }

    // Step 3: Review and edit
    function renderReviewStep() {
        const data = currentState.formData;
        
        return `
            <div class="form-section">
                <h2><i class="fas fa-edit"></i> Review and Edit</h2>
                <p class="helper-text">Check the extracted fields — the scan can be wrong. You can edit any field before saving.
</p>
                
                ${renderImagePreview()}
                <div class="card-preview">
                    <h3><i class="fas fa-id-card"></i> Extracted Information</h3>
                    
                    <!-- One form, nothing folded: card fields, then priority, notes and follow-up,
                         then when and where you met -->
                    <div class="form-grid scan-fields">
                        ${renderFormField('name', 'Name', data.name || '', 'text', 'Full name as it appears on the card')}
                        ${renderFormField('company', 'Company', data.company || '', 'text', 'Company/organization name')}
                        ${renderFormField('role', 'Role/Title', data.role || '', 'text', 'Job title or position')}
                        ${renderListField({ key: 'phones', label: 'Phone', addLabel: 'Add phone', type: 'tel',
                            values: data.phones || [], placeholder: 'Phone number with country code', error: currentState.errors.phones })}
                        ${renderListField({ key: 'emails', label: 'Email', addLabel: 'Add email', type: 'email',
                            values: data.emails || [], placeholder: 'Email address (optional)', error: currentState.errors.emails })}
                        ${renderFormField('linkedInUrl', 'LinkedIn Profile', data.linkedInUrl || '', 'url', 'LinkedIn profile URL (optional)')}
                        ${renderFormField('website', 'Website', data.website || '', 'text', 'Company website (optional)')}
                        <div class="form-group">
                            <label for="priority">Priority</label>
                            <select id="priority" class="${currentState.errors.priority ? 'error' : ''}">
                                <option value="Medium" ${data.priority === 'Medium' ? 'selected' : ''}>Medium</option>
                                <option value="High" ${data.priority === 'High' ? 'selected' : ''}>High</option>
                                <option value="Low" ${data.priority === 'Low' ? 'selected' : ''}>Low</option>
                            </select>
                        </div>
                        ${renderFormField('notes', 'Notes', data.notes || '', 'textarea', 'Additional notes about this contact')}
                        <div class="form-group">
                            <label class="scan-check" style="display: flex; align-items: center; gap: 0.5rem;">
                                <input type="checkbox" id="needsFollowUp" ${data.needsFollowUp ? 'checked' : ''}>
                                Needs Follow-up
                            </label>
                        </div>
                        <div class="form-group">
                            <label class="scan-check" style="display: flex; align-items: center; gap: 0.5rem;">
                                <input type="checkbox" id="needsReminder" ${data.needsReminder ? 'checked' : ''}>
                                Needs Reminder
                            </label>
                        </div>
                        ${renderFormField('meetingDate', 'Meeting Date', data.meetingDate || '', 'date', 'Date when you met this person')
                            .replace(/<\/div>\s*$/, `<div class="helper-text meeting-date-hint" id="meetingDateHint">${escapeHtml(dateHintText())}</div></div>`)}
                        ${renderFormField('meetingLocation', 'Meeting Location', data.meetingLocation || '', 'text', 'Where you met (city, venue, etc.)')}
                        <div class="form-group">
                            <label for="eventSelect">Meeting Event</label>
                            <select id="eventSelect">
                                <option value="">No event</option>
                                ${eventStore.getAllEvents().map(ev => `
                                    <option value="${escapeHtml(ev.id)}" ${data.eventId === ev.id ? 'selected' : ''}>
                                        ${escapeHtml(ev.name)} (${escapeHtml(formatDate(ev.startDate))} → ${escapeHtml(formatDate(ev.endDate))}, ${escapeHtml(ev.place)})
                                    </option>
                                `).join('')}
                            </select>
                            <div class="helper-text meeting-date-hint" id="eventHint">${escapeHtml(eventHintText())}</div>
                        </div>
                    </div>
                    
                    <!-- Stays at the bottom of the screen while scrolling, so Save is always visible.
                         When the contact already exists it scrolls with the page instead, and shows
                         one short line with Merge, Cancel and Save Contact next to it. -->
                    <div class="scan-save-bar${currentState.duplicate ? ' has-duplicate' : ''}">
                        <div class="button-group">
                        ${currentState.duplicate ? `
                            <span class="dup-line" id="duplicateWarning" role="alert"
                                  title="${escapeHtml(currentState.duplicate.name)} at ${escapeHtml(currentState.duplicate.company)} is already saved. Merge adds the phone, email and LinkedIn from this card.">
                                <i class="fas fa-exclamation-triangle"></i> This contact already exists. Merge or Cancel?
                            </span>
                            <span class="dup-actions" id="duplicateActions">
                                <button class="btn btn-success" id="mergeDuplicateBtn"><i class="fas fa-code-merge"></i> Merge</button>
                                <button class="btn btn-secondary" id="cancelDuplicateBtn">Cancel</button>
                            </span>
                        ` : ''}
                        <button class="btn btn-secondary" id="backBtn">
                            <i class="fas fa-arrow-left"></i> Back to Upload
                        </button>
                        <button class="btn btn-success" id="saveBtn">
                            <i class="fas fa-save"></i> Save Contact
                        </button>
                        </div>
                    </div>
                </div>
                ${renderOcrResult('text')}
            </div>
        `;
    }

    // Step 4: Saved confirmation
    function renderSavedStep() {
        const contact = currentState.savedContact;
        // After Merge the card went into an existing contact, so say that instead of "saved"
        const merged = currentState.mergedInto;
        const mergedName = escapeHtml(String(contact.name || '').trim() || 'Unnamed person');
        
        return `
            <div class="form-section" style="text-align: center;">
                <h2><i class="fas fa-check-circle" style="color: #2ecc71;"></i> ${merged ? `Merged into ${mergedName}` : 'Contact Saved!'}</h2>
                
                <div class="placeholder-section" style="border-color: #2ecc77; background-color: #f0fff4;">
                    <i class="fas fa-check-circle fa-3x" style="color: #2ecc71;"></i>
                    ${merged ? `
                    <p>The phone, email and LinkedIn from this card were added to ${mergedName}. Everything already saved was kept.</p>` : `
                    <p>Contact information has been saved to your contacts list.</p>`}
                    
                    ${renderImagePreview()}
                    
                    <div style="margin-top: 2rem; text-align: left; max-width: 600px; margin-left: auto; margin-right: auto;">
                        <h3><i class="fas fa-user-check"></i> Saved Contact Details:</h3>
                        <p><strong>Name:</strong> ${contact.name}</p>
                        <p><strong>Company:</strong> ${contact.company}</p>
                        <p><strong>Role:</strong> ${contact.role}</p>
                        ${contact.meetingEvent ? `<p><strong>Event:</strong> ${escapeHtml(contact.meetingEvent)}</p>` : ''}
                        ${contact.meetingLocation ? `<p><strong>Location:</strong>
                            <a href="https://maps.google.com/?q=${encodeURIComponent(contact.meetingLocation)}" target="_blank" rel="noopener" class="map-link">
                                <i class="fas fa-map-marker-alt"></i> ${escapeHtml(contact.meetingLocation)}
                            </a></p>` : ''}
                        ${(contact.emails || []).length ? `<p><strong>Email:</strong> ${contact.emails.map(e =>
                            `<a href="mailto:${encodeURIComponent(e).replace(/%40/g, '@')}" class="contact-link email-text">${escapeHtml(e).replace(/@/g, '@<wbr>').replace(/\./g, '<wbr>.')}</a>`).join(', ')}</p>` : ''}
                        ${(contact.phones || []).length ? `<p><strong>Phone:</strong> ${contact.phones.map(p =>
                            `<a href="tel:${escapeHtml(p.replace(/[^\d+]/g, ''))}" class="contact-link">${escapeHtml(p)}</a>`).join(', ')}</p>` : ''}
                    </div>
                    
                    <div class="button-group" style="justify-content: center; margin-top: 2rem;">
                        <button class="btn btn-primary" id="scanAnotherBtn">
                            <i class="fas fa-camera"></i> Scan Another Card
                        </button>
                        <button class="btn btn-secondary" id="viewContactsBtn">
                            <i class="fas fa-address-book"></i> View All Connections
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // Event suggestion
    function eventHintText() {
        if (currentState.eventManual) return '';
        const ev = eventStore.getEventById(currentState.formData.eventId);
        if (ev) return '';   // only the "no match" hint is shown
        return 'No event matches this meeting date.';
    }

    // Hint under the Meeting Date, once the user has chosen a Meeting Event
    function dateHintText() {
        const ev = currentState.eventManual ? eventStore.getEventById(currentState.formData.eventId) : null;
        return meetingDateHint(ev, currentState.formData.meetingDate, currentState.dateFromEvent);
    }
    function syncDateHint() {
        const hint = document.getElementById('meetingDateHint');
        if (hint) hint.textContent = dateHintText();
    }

    // Pick the event whose dates contain the meeting date; fill the location from its place
    function applyEventSuggestion() {
        const data = currentState.formData;
        const ev = eventStore.suggestEventForDate(data.meetingDate);
        data.eventId = ev ? ev.id : '';
        data.meetingEvent = ev ? ev.name : '';
        if (ev && (!data.meetingLocation || currentState.locationAuto)) {
            data.meetingLocation = ev.place;
            currentState.locationAuto = true;
        } else if (!ev && currentState.locationAuto) {
            data.meetingLocation = '';
            currentState.locationAuto = false;
        }
    }

    // Update the event select, location input and hint without re-rendering the form
    function syncEventFields() {
        const data = currentState.formData;
        const select = document.getElementById('eventSelect');
        if (select) select.value = data.eventId || '';
        const location = document.getElementById('meetingLocation');
        if (location) location.value = data.meetingLocation || '';
        const hint = document.getElementById('eventHint');
        if (hint) hint.textContent = eventHintText();
    }

    // Helper functions for rendering
    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function renderImagePreview() {
        if (!currentState.imageData) return '';
        
        return `
            <div class="upload-preview">
                <img src="${currentState.imageData.dataUrl}" alt="Uploaded business card" class="preview-image">
            </div>
        `;
    }

    function renderFormField(name, label, value, type = 'text', placeholder = '') {
        const error = currentState.errors[name];
        return `
            <div class="form-group">
                <label for="${name}">${label}</label>
                ${type === 'textarea' ? 
                    `<textarea id="${name}" placeholder="${placeholder}" class="${error ? 'error' : ''}">${value || ''}</textarea>` :
                    `<input type="${type}" id="${name}" value="${value || ''}" placeholder="${placeholder}" class="${error ? 'error' : ''}">`
                }
                ${error ? `<div class="error-message" style="color: #e74c3c; font-size: 0.85rem; margin-top: 0.25rem;">${error}</div>` : ''}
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

    function formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' bytes';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    // Event handlers
    function attachEventListeners() {
        switch (currentState.step) {
            case 'upload':
                attachUploadStepListeners();
                break;
            case 'review':
                attachReviewStepListeners();
                break;
            case 'saved':
                attachSavedStepListeners();
                break;
        }
    }

    function attachUploadStepListeners() {
        const uploadArea = document.getElementById('uploadArea');
        const fileInput = document.getElementById('fileInput');
        const demoBtn = document.getElementById('demoBtn');
        const extractBtn = document.getElementById('extractBtn');

        if (uploadArea) {
            uploadArea.addEventListener('click', () => fileInput.click());
            uploadArea.addEventListener('dragover', handleDragOver);
            uploadArea.addEventListener('dragleave', handleDragLeave);
            uploadArea.addEventListener('drop', handleDrop);
        }

        if (fileInput) {
            fileInput.addEventListener('change', handleFileSelect);
        }

        if (demoBtn) {
            demoBtn.addEventListener('click', loadDemoCard);
        }

        if (extractBtn) {
            extractBtn.addEventListener('click', startExtraction);
        }
    }

    function attachReviewStepListeners() {
        const backBtn = document.getElementById('backBtn');
        const saveBtn = document.getElementById('saveBtn');

        // Update form data on input changes
        // Phone and email lists keep formData.phones / formData.emails up to date
        const reviewRoot = container;
        wireListField(reviewRoot, 'phones', values => { currentState.formData.phones = values; currentState.formData.phone = values[0] || ''; });
        wireListField(reviewRoot, 'emails', values => { currentState.formData.emails = values; currentState.formData.email = values[0] || ''; });
        const inputs = ['name', 'company', 'role', 'linkedInUrl', 'website', 
                       'meetingDate', 'meetingLocation', 'notes'];
        
        inputs.forEach(id => {
            const element = document.getElementById(id);
            if (element) {
                element.addEventListener('input', (e) => {
                    currentState.formData[id] = e.target.value;
                    // Changing name or company makes an earlier duplicate warning stale
                    if ((id === 'name' || id === 'company') && currentState.duplicate) {
                        currentState.duplicate = null;
                        document.getElementById('duplicateWarning')?.remove();
                        document.getElementById('duplicateActions')?.remove();
                        document.querySelector('.scan-save-bar')?.classList.remove('has-duplicate');
                    }
                });
            }
        });

        // Meeting date drives the event suggestion until the user picks an event
        const dateInput = document.getElementById('meetingDate');
        if (dateInput) {
            dateInput.addEventListener('input', () => {
                // Typed by hand: choosing an event later never changes it
                currentState.dateManual = true;
                currentState.dateFromEvent = false;
                if (!currentState.eventManual) {
                    applyEventSuggestion();
                    syncEventFields();
                }
                syncDateHint();
            });
        }
        const locationInput = document.getElementById('meetingLocation');
        if (locationInput) {
            locationInput.addEventListener('input', () => {
                currentState.locationAuto = false; // user typed it, never overwrite
            });
        }
        const eventSelect = document.getElementById('eventSelect');
        if (eventSelect) {
            eventSelect.addEventListener('change', (e) => {
                currentState.eventManual = true;
                const ev = eventStore.getEventById(e.target.value);
                currentState.formData.eventId = ev ? ev.id : '';
                currentState.formData.meetingEvent = ev ? ev.name : '';
                if (ev && (!currentState.formData.meetingLocation || currentState.locationAuto)) {
                    currentState.formData.meetingLocation = ev.place;
                    currentState.locationAuto = true;
                }
                // An event is a date range: a Meeting Date that was not typed by hand becomes
                // the event's first day. No event chosen: the date stays as it is.
                if (ev && (!currentState.formData.meetingDate || !currentState.dateManual)) {
                    currentState.formData.meetingDate = ev.startDate;
                    currentState.dateFromEvent = true;
                    const dateField = document.getElementById('meetingDate');
                    if (dateField) dateField.value = ev.startDate;
                }
                syncEventFields();
                syncDateHint();
            });
        }
        // Handle select and checkboxes
        const prioritySelect = document.getElementById('priority');
        if (prioritySelect) {
            prioritySelect.addEventListener('change', (e) => {
                currentState.formData.priority = e.target.value;
            });
        }

        const needsFollowUpCheck = document.getElementById('needsFollowUp');
        if (needsFollowUpCheck) {
            needsFollowUpCheck.addEventListener('change', (e) => {
                currentState.formData.needsFollowUp = e.target.checked;
            });
        }

        const needsReminderCheck = document.getElementById('needsReminder');
        if (needsReminderCheck) {
            needsReminderCheck.addEventListener('change', (e) => {
                currentState.formData.needsReminder = e.target.checked;
            });
        }

        document.getElementById('mergeDuplicateBtn')?.addEventListener('click', mergeIntoExisting);
        // Remember whether "More" is open when the form is drawn again
        document.getElementById('scanMore')?.addEventListener('toggle', (e) => {
            currentState.moreOpen = e.target.open;
        });
        document.getElementById('cancelDuplicateBtn')?.addEventListener('click', () => {
            currentState.duplicate = null;
            render();
        });
        if (backBtn) {
            backBtn.addEventListener('click', () => {
                currentState.step = 'upload';
                currentState.message = {
                    type: 'info',
                    text: 'You can upload a different image or try the demo card.'
                };
                render();
            });
        }

        if (saveBtn) {
            saveBtn.addEventListener('click', saveContact);
        }
    }

    function attachSavedStepListeners() {
        const scanAnotherBtn = document.getElementById('scanAnotherBtn');
        const viewContactsBtn = document.getElementById('viewContactsBtn');

        if (scanAnotherBtn) {
            scanAnotherBtn.addEventListener('click', () => {
                resetState();
                render();
            });
        }

        if (viewContactsBtn) {
            viewContactsBtn.addEventListener('click', () => {
                // Navigate to contacts page
                if (window.router) {
                    window.router.navigateTo('/contacts');
                }
            });
        }
    }

    // File handling functions
    function handleDragOver(e) {
        e.preventDefault();
        e.stopPropagation();
        const uploadArea = document.getElementById('uploadArea');
        if (uploadArea) uploadArea.classList.add('dragover');
    }

    function handleDragLeave(e) {
        e.preventDefault();
        e.stopPropagation();
        const uploadArea = document.getElementById('uploadArea');
        if (uploadArea) uploadArea.classList.remove('dragover');
    }

    function handleDrop(e) {
        e.preventDefault();
        e.stopPropagation();
        
        const uploadArea = document.getElementById('uploadArea');
        if (uploadArea) uploadArea.classList.remove('dragover');
        
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleImageFile(files[0]);
        }
    }

    function handleFileSelect(e) {
        const files = e.target.files;
        if (files.length > 0) {
            handleImageFile(files[0]);
        }
    }

    async function handleImageFile(file) {
        if (!file.type.match('image.*')) {
            showMessage('error', 'Please select an image file (JPG, PNG, SVG).');
            render();   // show the error
            return;
        }

        if (file.size > 5 * 1024 * 1024) { // 5MB limit
            showMessage('error', 'File size must be less than 5MB.');
            render();
            return;
        }

        try {
            currentState.isLoading = true;
            updateUI();
            
            const imageData = await readImageFile(file);
            currentState.imageData = imageData;
            currentState.demoCardType = null; // an uploaded photo uses the next demo extraction
            currentState.isLoading = false;
            
            render();
            startExtraction(); // read the card right away
        } catch (error) {
            currentState.isLoading = false;
            showMessage('error', 'Failed to read image file. Please try again.');
            console.error('Error reading image:', error);
            render();
        }
    }

    async function loadDemoCard() {
        try {
            currentState.isLoading = true;
            updateUI();
            
            // Pick the next demo card and load its image as a data URL (a blob: URL
            // would stop working after a page reload, and the card image is saved with the contact)
            const cardType = pickDemoCard(contactStore.getAllContacts());
            const response = await fetch(DEMO_CARD_IMAGES[cardType]);
            if (!response.ok) throw new Error(`Demo card image not found (${response.status})`);
            const blob = await response.blob();
            const file = new File([blob], `demo-card-${cardType}.svg`, { type: 'image/svg+xml' });
            currentState.imageData = await readImageFile(file);
            currentState.demoCardType = cardType;
            currentState.isLoading = false;
            
            render();
            startExtraction(); // read the card right away
        } catch (error) {
            currentState.isLoading = false;
            showMessage('error', 'Failed to load demo card.');
            console.error('Error loading demo card:', error);
        }
    }

    async function startExtraction() {
        if (!currentState.imageData) {
            showMessage('error', 'Please upload an image first.');
            return;
        }
        currentState.step = 'extracting';
        currentState.message = null;
        render();
        let fields = { name: '', company: '', role: '', phones: [], emails: [], phone: '', email: '', linkedInUrl: '', website: '', meetingDate: '' };
        try {
            const { text, confidence, lines } = await recognizeCard(currentState.imageData.dataUrl, showOcrProgress);
            localStorage.setItem('flipcard-ocr-downloaded', '1');   // the engine is in the browser now
            fields = parseCardText(lines);
            currentState.ocr = { text, confidence, fields, dateFromCard: /\b20\d{2}[-\/.]\d{1,2}[-\/.]\d{1,2}\b/.test(text) };
            currentState.message = null;   // no reminder after recognition
        } catch (error) {
            console.error('OCR error:', error);
            currentState.ocr = null;
            showMessage('error', `Text recognition failed (${error.message || error}). You can type the fields in by hand.`);
        }
        if (!fields.meetingDate) {
            const d = new Date();
            const pad = n => String(n).padStart(2, '0');
            fields.meetingDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        }
        currentState.formData = {
            ...fields,
            priority: 'Medium',
            needsFollowUp: false,   // off by default; turn on by hand to follow up
            needsReminder: false,
            notes: ''
        };
        currentState.step = 'review';
        currentState.errors = {};
        currentState.eventManual = false;
        currentState.locationAuto = false;
        currentState.dateManual = false;
        currentState.dateFromEvent = false;
        applyEventSuggestion();
        render();
    }

    async function saveContact(duplicateConfirmed = false) {
        // Validate form data
        const validation = validateContact(currentState.formData);
        
        if (!validation.isValid) {
            currentState.errors = validation.errors;
            showMessage('error', 'Please fix the errors in the form before saving.');
            render();
            return;
        }

        // Warn before creating a second contact with the same name and company
        const duplicate = contactStore.findDuplicate(currentState.formData.name, currentState.formData.company);
        if (duplicate && duplicateConfirmed !== true) {
            currentState.duplicate = duplicate;   // shown once, next to the Save, Merge and Cancel buttons
            render();
            return;
        }
        currentState.duplicate = null;

        try {
            currentState.isLoading = true;
            updateUI();

            // Prepare contact data
            const contactData = {
                ...currentState.formData,
                name: String(currentState.formData.name || '').trim(),
                company: String(currentState.formData.company || '').trim(),
                cardImage: currentState.imageData.dataUrl // Store data URL
            };

            // Save to contact store
            const savedContact = contactStore.addContact(contactData);
            currentState.savedContact = savedContact;
            currentState.mergedInto = false;
            currentState.step = 'saved';
            currentState.isLoading = false;
            currentState.errors = {};
            
            currentState.message = null;   // the page heading already says "Contact Saved!"
            render();
        } catch (error) {
            currentState.isLoading = false;
            showMessage('error', 'Failed to save contact. Please try again.');
            console.error('Save error:', error);
            render();
        }
    }

    // Merge the scanned card into the existing contact with the same name and company.
    // Everything already saved (notes, where met, why to contact, ...) is kept; only the
    // phone numbers, emails and LinkedIn from the scan are added. A saved LinkedIn is
    // never replaced. With contact details added, a Not yet connected person becomes Connected.
    function mergeIntoExisting() {
        const existing = currentState.duplicate && contactStore.getContactById(currentState.duplicate.id);
        if (!existing) {
            currentState.duplicate = null;
            render();
            return;
        }
        const validation = validateContact(currentState.formData);
        if (!validation.isValid) {
            currentState.errors = validation.errors;
            currentState.duplicate = null;
            showMessage('error', 'Please fix the errors in the form before saving.');
            render();
            return;
        }
        const scanned = currentState.formData;
        const updates = {
            phones: [...getPhones(existing), ...getPhones(scanned)],
            emails: [...getEmails(existing), ...getEmails(scanned)]
        };
        const scannedLinkedIn = String(scanned.linkedInUrl || '').trim();
        if (!String(existing.linkedInUrl || '').trim() && scannedLinkedIn) updates.linkedInUrl = scannedLinkedIn;
        // The scanned card image is kept only if the contact had no image yet
        if (!existing.cardImage && currentState.imageData?.dataUrl) updates.cardImage = currentState.imageData.dataUrl;
        const merged = contactStore.updateContact(existing.id, updates);
        currentState.duplicate = null;
        if (!merged) {
            showMessage('error', 'Failed to merge. Please try again.');
            render();
            return;
        }
        currentState.savedContact = merged;
        currentState.mergedInto = true;
        currentState.step = 'saved';
        currentState.errors = {};
        currentState.message = null;   // the heading already says it was merged
        render();
    }

    function showMessage(type, text) {
        currentState.message = { type, text };
    }

    function updateUI() {
        // Update button states if they exist
        const extractBtn = document.getElementById('extractBtn');
        if (extractBtn) {
            extractBtn.disabled = !currentState.imageData || currentState.isLoading;
        }
        
        const demoBtn = document.getElementById('demoBtn');
        if (demoBtn) {
            demoBtn.disabled = currentState.isLoading;
        }
    }

    function resetState() {
        currentState = {
            step: 'upload',
            imageData: null,
            extractionResult: null,
            ocr: null,
            formData: {},
            errors: {},
            isLoading: false,
            eventManual: false,
            locationAuto: false,
            dateManual: false,
            dateFromEvent: false,
            message: null   // no banner: the subtitle already says what to do
        };
    }


    // Start rendering
    render();
}