// A 3D Rolodex, built with CSS 3D transforms, laid out after a photo of a real one.
//
// It faces you upright. A dark plastic frame with a top rim and two side arms holds
// the cards; ridged knobs stick out at both sides at axle height; a deep base tray sits
// below with "ROLODEX" on its front. The cards hang on an axle in the middle: the front
// card stands up above it, the cards already flipped lean back behind it (their index
// tabs peek over the top), and the cards still to come hang down below it, with their
// tabs stacking at the bottom. Two tall black slots show where the cards ride the rails.
//
// A flip turns one card around the axle: the front card tips back onto the stack behind
// it, and the next card swings up from below, out of and back into the screen.
//
// createRolodex({ cards, front, className, snapWrap }) -> { el, flipNext(), flipTo(i), front }
//   snapWrap: a card that wraps around the drum (from the back of the stack to the far end
//   of the cards below) jumps there at once instead of swinging across the front
//   cards: [{ tab, tabPos 0..1 or tabLeft %, tabClass, blankTab, lines: [..], title, sub, icon }]

// Angle (degrees, around the axle; positive leans the top away from you) for a card
// r places after the front card. r = 0 is the front card, r < 0 the stack behind it,
// r > 0 the cards hanging below, the next one swung furthest toward you.
function slotAngle(r) {
    // Front card: upright, leaning toward you just a little (never exactly 0, which
    // Chrome would draw flat and clip the tab above it)
    if (r === 0) return -5;
    if (r < 0) return r >= -5 ? 3 + 7 * (-r - 1) : 48;    // behind it, each a little further back
    return r <= 5 ? -161 - 4.5 * (r - 1) : -200;          // hanging below, nearly straight down
}

// How much higher each card behind the front one sits, so their top edges and tabs
// step upward like in the photo (B nearest and lowest, C furthest and highest)
function slotLift(r) {
    if (r >= 0) return 0;
    return Math.min(-r, 5) * 0.42;
}

// Flat (cel-style) shading per place: the front card is brightest
function slotShade(r) {
    if (r === 0) return 0;
    if (r < 0) return Math.min(0.05 + 0.04 * -r, 0.3);
    return Math.min(0.04 + 0.035 * r, 0.25);
}

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function tabHTML(c, withText) {
    if (!c.tab && !c.blankTab) return '';
    const left = c.tabLeft ?? Math.round((c.tabPos ?? 0.5) * 66) + 10;
    // A tab without letters can still have its own colour (tabClass)
    const cls = c.tab ? (c.tabClass || '') : (c.tabClass || 'rolo-tab-blank');
    return `<span class="rolo-tab ${esc(cls)}" style="left:${left}%">${withText && c.tab ? esc(c.tab) : ''}</span>`;
}

export function createRolodex({ cards, front = 0, className = '', snapWrap = false }) {
    const el = document.createElement('div');
    el.className = `rolo ${className}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `
        <div class="rolo-stage">
            <div class="rolo-shadow"></div>
            <div class="rolo-frame">
                <div class="rolo-rim"></div>
                <div class="rolo-inside"></div>
                <div class="rolo-arm rolo-arm-l"></div>
                <div class="rolo-arm rolo-arm-r"></div>
            </div>
            <div class="rolo-axle"><span class="rolo-nut"></span></div>
            <div class="rolo-drum">
                ${cards.map((c, i) => `
                    <div class="rolo-card" data-i="${i}">
                        <div class="rolo-face rolo-front">
                            ${c.lines ? `<div class="rolo-typed">${c.lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>` : ''}
                            ${c.title ? `<div class="rolo-title">${c.icon || ''}<span>${esc(c.title)}</span></div>` : ''}
                            ${c.sub ? `<div class="rolo-sub">${esc(c.sub)}</div>` : ''}
                        </div>
                        <div class="rolo-face rolo-back"></div>
                        <!-- Tabs live outside the faces: the faces are shaded with a filter,
                             and Chrome clips a filtered element to its own box -->
                        <div class="rolo-tabs rolo-tabs-front">${tabHTML(c, true)}</div>
                        <div class="rolo-tabs rolo-tabs-back">${tabHTML(c, false)}</div>
                    </div>`).join('')}
            </div>
            <div class="rolo-slots"><span></span><span></span></div>
            <div class="rolo-knob rolo-knob-l"><span class="rolo-knob-hub"></span><span class="rolo-knob-wheel"></span></div>
            <div class="rolo-knob rolo-knob-r"><span class="rolo-knob-hub"></span><span class="rolo-knob-wheel"></span></div>
            <div class="rolo-base"><span class="rolo-brand">ROLODEX</span></div>
        </div>`;

    const cardEls = [...el.querySelectorAll('.rolo-card')];
    const n = cardEls.length;
    const api = { el, front };

    function layout() {
        cardEls.forEach((card, i) => {
            // Place relative to the front card, wrapped around the drum
            let r = ((i - api.front) % n + n) % n;
            if (r > n / 2) r -= n;
            // Wrapping around (e.g. from the back of the stack to the bottom of the cards
            // below): without this the card's transition swings it across the whole front
            // while it fades out, and looks like the flipping card tearing in half
            const wraps = snapWrap && card._r !== undefined && Math.abs(r - card._r) > n / 2;
            card._r = r;
            if (wraps) card.style.transition = 'none';
            card.style.setProperty('--a', slotAngle(r) + 'deg');
            card.style.setProperty('--lift', -slotLift(r) + 'em');
            card.style.setProperty('--shade', slotShade(r));
            card.style.opacity = r < -5 || r > 5 ? 0 : 1;
            card.style.zIndex = String(r === 0 ? 50 : r < 0 ? 40 + r : 30 - r);
            card.classList.toggle('is-front', r === 0);
            if (wraps) {
                card.getBoundingClientRect();   // apply the jump now, then turn transitions back on
                card.style.transition = '';
            }
        });
    }

    api.flipNext = () => { api.front = (api.front + 1) % n; layout(); };
    api.flipTo = (i) => { api.front = ((i % n) + n) % n; layout(); };
    layout();
    return api;
}

// Cards for the opening, as in the photo: the front card carries typed lines, the
// cards just behind it carry the blue C, D and B index tabs (B nearest, C furthest),
// and the cards hanging below show blank white tabs at the bottom.
// The list ends where the opening's flips stop: card 0 in front.
export function letterCards() {
    const n = 12;
    const cards = Array.from({ length: n }, () => ({}));
    cards[0] = {};   // the front card is a blank white card
    cards[1] = { blankTab: true, tabLeft: 33 };
    cards[2] = { blankTab: true, tabLeft: 56 };
    cards[4] = { blankTab: true, tabPos: 0.4 };
    // Tab places from the photo: C left of center, D right of center, B further right
    // Colour-only tabs, no letters: mustard, muted teal and warm brown
    cards[n - 1] = { blankTab: true, tabLeft: 65, tabClass: 'intro-tab-brown' };
    cards[n - 2] = { blankTab: true, tabLeft: 57, tabClass: 'intro-tab-teal' };
    cards[n - 3] = { blankTab: true, tabLeft: 30, tabClass: 'intro-tab-mustard' };
    return cards;
}
