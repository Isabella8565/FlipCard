// Navigation: a Rolodex sidebar (desktop) or top bar (mobile).
// The four options stand next to a small 3D Rolodex; switching pages flips the
// Rolodex to that page's card.
import { createRolodex, cssEase, releaseTabs } from './rolodex3d.js';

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

// The sidebar Rolodex holds each page's card twice, so it always flips the same way.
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
let flipRun = 0;          // counts renders, so an older flip stops when the sidebar is drawn again
const FLIP_GAP_MS = 170;  // a new card starts turning every 170 ms
const FLIP_TURN_MS = 620; // each turn takes 0.62 s
const LABEL_FADE_MS = 350; // a falling card's label fades back in over 0.35 s once it has landed
// The sidebar card's ease, the same curve as CSS cubic-bezier(0.34, 1.32, 0.52, 1): springs a
// little past its place and back
function springEase(p) {
    const x1 = 0.34, y1 = 1.32, x2 = 0.52, y2 = 1;
    const bez = (u, a, b) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
    let lo = 0, hi = 1, u = p;
    for (let k = 0; k < 30; k++) { u = (lo + hi) / 2; if (bez(u, x1, x2) < p) lo = u; else hi = u; }
    return p <= 0 ? 0 : p >= 1 ? 1 : bez(u, y1, y2);
}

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

    // Start from the card shown last time, then flip card by card to this page. The drum turns
    // backwards (towards lower card numbers), as in the opening: the top card falls forward over
    // the axle as one piece and lands on the cards below. (Turning forwards, the card below swung
    // up while the one above stayed, which looked like a card tearing.) The first render has
    // nothing to flip from and picks the same card as before.
    const N = ROLODEX_CARDS.length;
    const target = (() => {
        if (rolodexFront === null) return Math.max(0, ROLODEX_CARDS.findIndex(c => c.path === active));
        for (let k = 1; k <= N; k++) {
            const i = ((rolodexFront - k) % N + N) % N;
            if (ROLODEX_CARDS[i].path === active) return i;
        }
        return 0;
    })();
    const start = rolodexFront ?? target;
    const rolodex = createRolodex({ cards: ROLODEX_CARDS, front: start, className: 'rolo-side' });
    container.querySelector('#sideRolodex').appendChild(rolodex.el);
    rolodexFront = target;

    flipRun++;                                     // stops a flip still running from the last render
    if (start !== target) {
        const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduceMotion) {
            rolodex.flipTo(target);
        } else {
            // Same timing as before: a new card starts turning every 170 ms and each turn takes
            // 0.62 s with the same springy ease. All of it is drawn once per frame from one clock
            // (the frame's own timestamp), so the moving cards cannot drift apart when the machine
            // is busy (for example while screen recording) and frames drop or timers fire late.
            const steps = ((start - target) % N + N) % N;
            const run = flipRun;
            let t0 = null;
            const turned = t => {                  // how many cards have turned at t ms
                let sum = 0;
                for (let k = 0; k < steps; k++) sum += springEase(Math.min(1, Math.max(0, (t - k * FLIP_GAP_MS) / FLIP_TURN_MS)));
                return sum;
            };
            const total = (steps - 1) * FLIP_GAP_MS + FLIP_TURN_MS;
            // Labels: hidden while their card falls (rolodex3d.js marks it is-falling), then faded
            // back in over 0.35 s with the "ease" curve, drawn here from the same clock as the
            // flip, never with a CSS opacity transition (see cssEase in rolodex3d.js)
            const cardEls = [...rolodex.el.querySelectorAll('.rolo-card')];
            const tabsOf = new Map(cardEls.map(c => [c, [...c.querySelectorAll('.rolo-tab')]]));
            const allTabs = [].concat(...tabsOf.values());
            const fadeFrom = new Map();            // card -> time its label started fading back in
            const wasFalling = new Set();
            let settled = false;
            const drawLabels = t => {
                cardEls.forEach(card => {
                    const tabs = tabsOf.get(card);
                    const falling = !settled && card.classList.contains('is-falling');
                    if (falling) { wasFalling.add(card); fadeFrom.delete(card); }
                    else if (wasFalling.has(card)) { wasFalling.delete(card); fadeFrom.set(card, t); }
                    let op = '';                     // '' = as the stylesheet says (fully shown)
                    if (falling) op = '0';
                    else if (fadeFrom.has(card)) {
                        const p = (t - fadeFrom.get(card)) / LABEL_FADE_MS;
                        if (p >= 1) fadeFrom.delete(card); else op = String(cssEase(p));
                    }
                    // While the opening is on screen it hides these labels itself (body.intro-open)
                    if (document.body.classList.contains('intro-open')) op = '';
                    tabs.forEach(tab => { tab.style.transition = 'none'; tab.style.opacity = op; });
                });
            };
            const frame = now => {
                if (run !== flipRun || !rolodex.el.isConnected) return;
                if (t0 === null) t0 = now;         // the first frame has painted: start the clock
                const t = now - t0;
                // (the ease springs a little past the target; the front mark stays on the target)
                if (t < total) { const pos = start - turned(t); rolodex.drawAt(pos, Math.max(pos, start - steps)); }
                else if (!settled) { settled = true; rolodex.settle(target); }
                drawLabels(t);
                if (settled && fadeFrom.size === 0) return releaseTabs(allTabs, rolodex.el);
                requestAnimationFrame(frame);
            };
            requestAnimationFrame(frame);
        }
    }
}
