// Navigation: a Rolodex sidebar (desktop) or top bar (mobile).
// The four options stand next to a small 3D Rolodex; switching pages flips the
// Rolodex forward to that page's card.
import { createRolodex } from './rolodex3d.js';

// Thin line icons (1.5px strokes), drawn as small SVGs so all four match
const icon = (body) => `
    <svg class="tab-icon-svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"
         fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const SCANNER_ICON = icon('<rect x="3" y="11" width="18" height="8" rx="2"/><path d="M5 11 L18 5"/><path d="M6.5 15 H12"/><circle cx="17" cy="15" r="0.6"/>');
const CARD_ICON = icon('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16 C6.8 14.4 11.2 14.4 12 16"/><path d="M14.5 10 H18 M14.5 13.5 H17"/>');
const CLOCK_ICON = icon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5 V12 L15 14"/>');
const CALENDAR_ICON = icon('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10 H20.5 M8 3 V7 M16 3 V7"/>');

const TABS = [
    { path: '/scan', label: 'Scan', sticker: 'sticker-mustard', icon: SCANNER_ICON, sub: 'Scan a card' },
    { path: '/contacts', label: 'Connections', sticker: 'sticker-teal', icon: CARD_ICON, sub: 'Flip through people' },
    { path: '/follow-up', label: 'Follow-up', sticker: 'sticker-cream', icon: CLOCK_ICON, sub: 'Who to call today' },
    { path: '/events', label: 'Events', sticker: 'sticker-wood', icon: CALENDAR_ICON, sub: 'Where you met' }
];

// The sidebar Rolodex holds each page's card twice, so it always flips forward.
// Each card carries a notebook index sticker with the page's full name, in its own
// color and its own place along the top, so all four stickers show side by side.
const ROLODEX_CARDS = [...TABS, ...TABS].map((t, i) => ({
    // Four overlapping steps across the top of the card, like a notebook's index tabs
    path: t.path, tab: t.label, tabClass: `sticker ${t.sticker}`, tabLeft: [-1, 20, 41, 62][i % 4],
    title: t.label, icon: t.icon, sub: t.sub
}));

// Which group the Contacts page shows: '' (everyone), 'connected' or 'not-connected'.
// Set by the two sub-items under Contacts in the sidebar; read by the Contacts page.
const CONTACT_GROUPS = [
    { group: 'connected', label: 'Contacts' },
    { group: 'not-connected', label: 'Prospects' }
];
// Remembered for this browser tab, so refreshing Contacts or Prospects keeps that list
let contactsGroup = sessionStorage.getItem('contacts-group') || '';
export const getContactsGroup = () => contactsGroup;
// Used by the Events page: '' opens Contacts with everyone (Connected and Want to Connect)
export const setContactsGroup = group => { contactsGroup = group; sessionStorage.setItem('contacts-group', group); };

let menuCloserAdded = false;
let contactsMenuOpen = false;   // remembered, so the menu stays open when the sidebar is drawn again
function setContactsMenu(root, open) {
    contactsMenuOpen = open;
    const tab = root.querySelector('.side-tab[data-menu="contacts"]');
    const menu = root.querySelector('#contactsMenu');
    if (!tab || !menu) return;
    tab.setAttribute('aria-expanded', String(open));
    menu.classList.toggle('is-sizer', !open);
}

let rolodexFront = null; // card shown on the last render, so the next render can flip from it
let flipTimer = null;

export function renderNavigation(container, currentPage = '/scan') {
    // The home page "/" shows the Scan page, so the Scan tab is the active one there
    const active = currentPage === '/' ? '/scan' : currentPage;
    container.innerHTML = `
        <div class="side">
            <div class="side-brand">
                <span class="logo-text">FlipCard</span>
            </div>
            <div class="side-desk"><div class="side-rolodex" id="sideRolodex"></div></div>
            <ul class="nav-links side-tabs" role="tablist">
                ${TABS.map(tab => `
                    <li>
                        <a href="#" class="nav-link side-tab ${active === tab.path ? 'active' : ''}"
                           ${tab.path === '/contacts'
                               ? `data-menu="contacts" aria-haspopup="true" aria-expanded="${contactsMenuOpen}"`
                               : `data-path="${tab.path}"`}
                           role="tab" aria-selected="${active === tab.path}">
                            <span class="tab-icon">${tab.icon}</span>
                            ${tab.label}
                        </a>
                        ${tab.path === '/contacts' ? `
                            <ul class="side-subtabs${contactsMenuOpen ? '' : ' is-sizer'}" id="contactsMenu">
                                ${CONTACT_GROUPS.map(g => `
                                    <li><a href="#" class="nav-link side-subtab ${active === '/contacts' && contactsGroup === g.group ? 'active' : ''}"
                                           data-path="/contacts" data-group="${g.group}"><span class="side-subtab-label" data-label="${g.label}">${g.label}</span></a></li>`).join('')}
                            </ul>` : ''}
                    </li>
                `).join('')}
            </ul>
            <p class="tabs-tagline">Turn the wheel,<br>flip a card</p>
        </div>
    `;

    // Contacts does not open a page: it only opens or closes a small menu under it with
    // Connected and Want to Connect. Each of those opens its list, and the menu stays open.
    // Clicking Contacts again (or Esc) closes it. The menu stays in the sidebar while
    // closed, invisible and with no height, so the sidebar width never changes.
    const contactsTab = container.querySelector('.side-tab[data-menu="contacts"]');
    contactsTab?.addEventListener('click', (e) => {
        e.preventDefault();
        setContactsMenu(container, contactsTab.getAttribute('aria-expanded') !== 'true');
    });
    // On a phone the menu floats over the page, so choosing Contacts or Prospects closes it
    const isPhone = () => window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
    container.querySelectorAll('.side-subtab').forEach(a =>
        a.addEventListener('click', () => {
            setContactsGroup(a.dataset.group);
            if (isPhone()) contactsMenuOpen = false;
        }));
    if (!menuCloserAdded) {
        menuCloserAdded = true;
        // On a phone, a tap anywhere outside the floating menu closes it
        document.addEventListener('click', (e) => {
            const nav = document.getElementById('nav');
            if (!nav || !(window.matchMedia && window.matchMedia('(max-width: 600px)').matches)) return;
            if (!e.target.closest('.side-tab[data-menu="contacts"], #contactsMenu')) setContactsMenu(nav, false);
        });
        // Esc closes the menu
        document.addEventListener('keydown', (e) => {
            const nav = document.getElementById('nav');
            if (e.key === 'Escape' && nav) setContactsMenu(nav, false);
        });
    }

    // Start from the card shown last time, then flip forward card by card to this page
    const target = (() => {
        const from = rolodexFront ?? -1;
        for (let k = 1; k <= ROLODEX_CARDS.length; k++) {
            const i = (from + k + ROLODEX_CARDS.length) % ROLODEX_CARDS.length;
            if (ROLODEX_CARDS[i].path === active) return i;
        }
        return 0;
    })();
    const start = rolodexFront ?? target;
    const rolodex = createRolodex({ cards: ROLODEX_CARDS, front: start, className: 'rolo-side' });
    container.querySelector('#sideRolodex').appendChild(rolodex.el);
    rolodexFront = target;

    clearInterval(flipTimer);
    if (start !== target) {
        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduceMotion) {
            rolodex.flipTo(target);
        } else {
            // Let the first frame paint, then flip one card at a time
            requestAnimationFrame(() => {
                rolodex.flipNext();
                flipTimer = setInterval(() => {
                    if (rolodex.front === target || !rolodex.el.isConnected) return clearInterval(flipTimer);
                    rolodex.flipNext();
                }, 170);
            });
        }
    }
}
