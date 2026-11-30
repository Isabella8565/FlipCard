// English date display for <input type="date">.
//
// Chrome draws date fields in the computer's own language (for example 年/月/日 on a
// Chinese system), and pages can't change that. This keeps each native date field and
// its calendar picker, hides the browser's own text, and shows the same date on top as
// MM/DD/YYYY (or "MM/DD/YYYY" when empty). The field's value stays YYYY-MM-DD, so
// nothing that reads, filters or saves dates changes.

const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
import { formatDate } from '../utils/date-format.js';

// Shown as "Nov 21, 2026", the same as every other date in the app
function toEnglish(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? formatDate(value) : '';
}

function enhance(input) {
    if (input.dataset.enDate) return;
    input.dataset.enDate = '1';

    const wrap = document.createElement('span');
    wrap.className = 'date-en';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    const text = document.createElement('span');
    text.className = 'date-en-text';
    text.setAttribute('aria-hidden', 'true');
    wrap.appendChild(text);

    const update = () => {
        const shown = toEnglish(nativeValue.get.call(input));
        text.textContent = shown || 'MM/DD/YYYY';
        wrap.classList.toggle('is-empty', !shown);
        const cs = getComputedStyle(input);
        text.style.left = (parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth)) + 'px';
    };

    // Pages sometimes set a date in code (e.g. the end date follows the start date), which
    // fires no event, so the field's own value property also refreshes the English text
    Object.defineProperty(input, 'value', {
        configurable: true,
        get() { return nativeValue.get.call(this); },
        set(v) { nativeValue.set.call(this, v); update(); }
    });
    input.addEventListener('input', update);
    input.addEventListener('change', update);
    update();
}

export function startEnglishDates(root) {
    if (!root) return;
    const run = () => root.querySelectorAll('input[type="date"]:not([data-en-date])').forEach(enhance);
    run();
    new MutationObserver(run).observe(root, { childList: true, subtree: true });
}
