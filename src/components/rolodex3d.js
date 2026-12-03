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
// drawAt(pos): draws the drum at an in-between position (e.g. 5.4 = 40% of the way from
//   card 6 to card 5 in front), with no CSS transitions. Every card's angle, height, shading
//   and opacity come from this one number, so a caller that sets it once per animation frame
//   can never get the parts of a flip out of step. settle(front) then ends at a whole card.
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

// Labels (index tabs) fade in drawn frame by frame, never with a CSS opacity transition: an
// opacity transition gives each tab its own compositor layer inside the 3D drum, and Chrome
// can then draw the cards wrongly (a white strip beside a grey one under the axle).
// The CSS "ease" curve, cubic-bezier(0.25, 0.1, 0.25, 1), the curve the tab transitions used
export function cssEase(p) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    const bez = (u, a, b) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
    let lo = 0, hi = 1, u = p;
    for (let k = 0; k < 30; k++) { u = (lo + hi) / 2; if (bez(u, 0.25, 0.25) < p) lo = u; else hi = u; }
    return bez(u, 0.1, 1);
}
// Hands tabs back to the stylesheet: its opacity is applied with no transition, then the
// stylesheet's transition is allowed again (nothing changes at that point, so nothing animates)
export function releaseTabs(tabs, root) {
    tabs.forEach(t => { t.style.transition = 'none'; t.style.opacity = ''; });
    root.getBoundingClientRect();
    tabs.forEach(t => { t.style.transition = ''; });
}
// Fades every tab under root in from 0 over ms, starting with the next frame
export function fadeInTabs(root, ms) {
    const tabs = [...root.querySelectorAll('.rolo-tab')];
    tabs.forEach(t => { t.style.transition = 'none'; t.style.opacity = '0'; });
    let t0 = null;
    const frame = now => {
        if (!root.isConnected) return;
        if (t0 === null) t0 = now;
        const p = (now - t0) / ms;
        if (p >= 1) return releaseTabs(tabs, root);
        tabs.forEach(t => { t.style.opacity = String(cssEase(p)); });
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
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

    // Values for one card at a whole slot r (the same numbers layout() uses)
    const slotStyle = r => ({ a: slotAngle(r), lift: -slotLift(r), shade: slotShade(r), op: r < -5 || r > 5 ? 0 : 1 });
    // markPos (default pos): the position used for the front mark, stacking order and the falling
    // label. The sidebar passes its target card here while its springy ease turns the drum a
    // little past the target, so the mark does not jump to the next card and back.
    api.drawAt = (pos, markPos = pos) => {
        cardEls.forEach((card, i) => {
            let rc = ((i - pos) % n + n) % n;        // place relative to the front, wrapped around the drum
            if (rc > n / 2) rc -= n;
            let mc = ((i - markPos) % n + n) % n;
            if (mc > n / 2) mc -= n;
            const m0 = Math.floor(mc), mf = mc - m0, m1 = mf > 0 ? m0 + 1 : m0;
            const r0 = Math.floor(rc), f = rc - r0, r1 = f > 0 ? r0 + 1 : r0;
            let A = slotStyle(r0), B = slotStyle(r1), mix = (x, y) => x + (y - x) * f;
            // Going round the back of the drum, from the last card below to the back of the stack
            // behind the front card. With few cards (the sidebar has 8) both places are on view,
            // so instead of swinging across the front the card fades out where it is and fades
            // in at its new place. (With 12 cards, as in the opening, this step is out of view.)
            if (r0 === -n / 2 && f > 0 && n / 2 <= 5) {
                A = slotStyle(n / 2);
                const out = f < 0.5, w = out ? 1 - 2 * f : 2 * f - 1, S = out ? A : B;
                mix = (x, y) => (out ? x : y);
                A = { ...S, op: S.op * w }; B = A;
            }
            card.style.transition = 'none';
            card.style.setProperty('--a', mix(A.a, B.a) + 'deg');
            card.style.setProperty('--lift', mix(A.lift, B.lift) + 'em');
            card.style.setProperty('--shade', mix(A.shade, B.shade));
            card.style.opacity = mix(A.op, B.op);
            // Stacking order and the front mark: the slot the card is moving into (as layout() does
            // the moment a flip starts, for the drum turning towards lower card numbers)
            card.style.zIndex = String(m1 === 0 ? 50 : m1 < 0 ? 40 + m1 : 30 - m1);
            card.classList.toggle('is-front', m1 === 0);
            // The card falling over the axle: its index tab is hidden while it crosses the front
            // (from 5% to 97% of the fall: past the ease's 3% spring at the end), so no label sweeps
            // across the cards
            card.classList.toggle('is-falling', m0 === 0 && mf > 0.05 && mf < 0.97);
            card._r = m1;
        });
    };
    api.settle = (i) => {
        api.front = ((i % n) + n) % n;
        cardEls.forEach(card => { card.style.transition = 'none'; card.classList.remove('is-falling'); });
        layout();                                    // the exact resting values, as before
        el.getBoundingClientRect();                  // apply them now, with no transition...
        cardEls.forEach(card => { card.style.transition = ''; });   // ...then allow transitions again
    };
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
