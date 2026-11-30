// A form field that holds a list of values (phones, emails), with "+" to add a row
// and "×" to remove one. Used by the Scan review form and the Edit Contact form.

function esc(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function rowHTML(key, type, value, placeholder, label) {
    return `
        <div class="list-field-row" style="display: flex; gap: 0.5rem; margin-bottom: 0.5rem;">
            <input type="${type}" data-list-input="${key}" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(label)}">
            <button type="button" class="btn btn-secondary list-field-remove" title="Remove" aria-label="Remove ${esc(label)}"
                style="padding: 0.4rem 0.75rem;"><i class="fas fa-times"></i></button>
        </div>`;
}

// key: 'phones' or 'emails'; idPrefix keeps ids unique per form (e.g. '' or 'edit_')
export function renderListField({ key, idPrefix = '', label, addLabel, type = 'text', values = [], placeholder = '', error = '' }) {
    const rows = values.length ? values : [''];
    return `
        <div class="form-group" data-list-field="${key}" data-type="${type}" data-placeholder="${esc(placeholder)}" data-label="${esc(label)}" id="${idPrefix}${key}Field">
            <label>${label}</label>
            <div class="list-field-rows">
                ${rows.map(v => rowHTML(key, type, v, placeholder, label)).join('')}
            </div>
            <button type="button" class="btn btn-secondary list-field-add" id="${idPrefix}${key}Add" style="padding: 0.3rem 0.75rem;">
                <i class="fas fa-plus"></i> ${addLabel}
            </button>
            ${error ? `<div class="error-message" style="color: #e74c3c; font-size: 0.85rem; margin-top: 0.25rem;">${esc(error)}</div>` : ''}
        </div>`;
}

// Non-empty, trimmed values, without repeats (ignoring case)
export function readListField(root, key) {
    const seen = new Set();
    return [...root.querySelectorAll(`[data-list-input="${key}"]`)]
        .map(input => input.value.trim())
        .filter(v => {
            const k = v.toLowerCase();
            if (!v || seen.has(k)) return false;
            seen.add(k);
            return true;
        });
}

// Add/remove rows in place (no page re-render, so other typed fields are kept).
// onChange(values) runs after every edit, add or remove.
export function wireListField(root, key, onChange = () => {}) {
    const field = root.querySelector(`[data-list-field="${key}"]`);
    if (!field) return;
    const rows = field.querySelector('.list-field-rows');
    const changed = () => onChange(readListField(root, key));

    field.addEventListener('click', (e) => {
        if (e.target.closest('.list-field-add')) {
            rows.insertAdjacentHTML('beforeend', rowHTML(key, field.dataset.type, '', field.dataset.placeholder, field.dataset.label));
            rows.lastElementChild.querySelector('input').focus();
            changed();
        } else if (e.target.closest('.list-field-remove')) {
            const row = e.target.closest('.list-field-row');
            if (rows.children.length > 1) {
                row.remove();
            } else {
                row.querySelector('input').value = ''; // keep one empty row
            }
            changed();
        }
    });
    field.addEventListener('input', changed);
}
