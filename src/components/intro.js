// Opening animation: on a plain cream background a Rolodex grows in the middle of the
// screen while six white cards burst out of it, flips a few cards, shows "FlipCard", then shrinks into its place in the
// sidebar and the app appears. It always plays to the end; nothing skips it.
import { createRolodex, letterCards, fadeInTabs } from './rolodex3d.js';

// Timeline (about 2.6 seconds in total):
//   0 - 0.7 s      the Rolodex grows in
//   0.38 - 1.26 s  6 blank cards flip one after another with no pause. Each flip takes
//                  half as long as one of the old 3 flips (240, 280, 360 ms), so the 6 flips
//                  take the same 0.88 s in total; the last one eases to a stop.
//                  The colour-only tabs stay hidden while the cards flip.
//   1.05 - 1.95 s  "FlipCard" fades in slowly (about 0.9 s), large
//   1.95 - 2.15 s  "FlipCard" stays fully on screen (1 second less than before)
//   2.15 - 2.6 s   it shrinks into the sidebar and the scene fades
const WHIR_START_MS = 380;
// Each old flip (240, 280, 360 ms) split into two flips of half the time: 880 ms in total
const FLIP_STEPS = [120, 120, 140, 140, 180, 180];
const TITLE_AT_MS = 1050;
const END_AT_MS = 2150;
const FLY_MS = 450;

// ---------- Scene: six white cards burst out of the Rolodex like a party popper ----------
// Final spot (percent of screen, card centre), size, final tilt, and how each card flies:
// delay and flight time in ms, arc = how far the path bends sideways (share of the
// distance, sign = side), spin = extra turn during the flight, drift = rhythm and direction.
const BURST_CARDS = [
    { x: 29, y: 46, size: 'large',  tilt: -25, delay: 0,   fly: 560, arc:  0.28, spin: -200, driftMs: 700, dy: -8 },
    { x: 17, y: 22, size: 'medium', tilt: -12, delay: 70,  fly: 680, arc: -0.34, spin:  160, driftMs: 820, dy:  8 },
    { x: 77, y: 70, size: 'large',  tilt:  20, delay: 30,  fly: 600, arc: -0.22, spin:  220, driftMs: 760, dy: -8 },
    { x: 87, y: 86, size: 'medium', tilt: -16, delay: 160, fly: 700, arc:  0.30, spin: -170, driftMs: 900, dy:  8 },
    { x: 69, y: 27, size: 'small',  tilt:  -6, delay: 110, fly: 520, arc:  0.40, spin:  250, driftMs: 650, dy: -8 },
    { x: 20, y: 73, size: 'medium', tilt:   8, delay: 200, fly: 640, arc: -0.26, spin: -230, driftMs: 860, dy:  8 },
];
const BURST_STEPS = 32;                                      // keyframes along each curved path
const easeOutBack = u => { const c = 1.25; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; }; // slight overshoot
const easeOutCubic = u => 1 - (1 - u) ** 3;

// Runs fn once the page's first paint has reached the screen. On a cold first load the
// browser can run animation frames for a while before anything is shown (measured: the
// first paint came about 100 ms after two animation frames), so frames alone are not enough.
// Browsers without paint timing, or if no paint entry arrives within 600 ms: run fn anyway.
function afterFirstPaint(fn) {
    let done = false;
    const go = () => { if (!done) { done = true; fn(); } };
    const painted = () => performance.getEntriesByType && performance.getEntriesByType('paint').length > 0;
    const supported = window.PerformanceObserver && (PerformanceObserver.supportedEntryTypes || []).includes('paint');
    if (!supported || painted()) return go();
    const po = new PerformanceObserver(() => { po.disconnect(); go(); });
    po.observe({ type: 'paint', buffered: true });
    setTimeout(() => { po.disconnect(); go(); }, 600);
}

// The last flip's ease-out, the same curve as CSS cubic-bezier(0.25, 0.6, 0.35, 1)
function lastTurnEase(p) {
    const x1 = 0.25, y1 = 0.6, x2 = 0.35, y2 = 1;
    const bez = (u, a, b) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
    let lo = 0, hi = 1, u = p;
    for (let k = 0; k < 30; k++) { u = (lo + hi) / 2; if (bez(u, x1, x2) < p) lo = u; else hi = u; }
    return bez(u, y1, y2);
}

// The tabs' fade-in after the flips: 0.3 s with the CSS "ease" curve, cubic-bezier(0.25, 0.1, 0.25, 1)
// (the same fade the .rolo-tab transition gave)
const TABS_FADE_MS = 300;
function tabsEase(p) {
    const x1 = 0.25, y1 = 0.1, x2 = 0.25, y2 = 1;
    const bez = (u, a, b) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
    let lo = 0, hi = 1, u = p;
    for (let k = 0; k < 30; k++) { u = (lo + hi) / 2; if (bez(u, x1, x2) < p) lo = u; else hi = u; }
    return bez(u, y1, y2);
}

function burstCardsHTML() {
    return BURST_CARDS.map(c =>
        `<div class="intro-fly" style="--x:${c.x}%;--y:${c.y}%;--r:${c.tilt}deg">` +
        `<div class="intro-drift" style="--drift-ms:${c.driftMs}ms;--drift-delay:${c.delay + c.fly}ms;--dy:${c.dy}px">` +
        `<div class="intro-card ${c.size}"></div></div></div>`).join('');
}

// Fly each card from the Rolodex centre to its spot along a curve, past it a little and back
function burstCards(intro) {
    const wrap = intro.querySelector('.intro-rolodex-wrap');
    // Centre of the Rolodex at full size (offset sizes ignore the grow animation's scale;
    // the wrap is centred on its left edge by translateX(-50%))
    const ox = wrap.offsetLeft, oy = wrap.offsetTop + wrap.offsetHeight / 2;
    intro.querySelectorAll('.intro-fly').forEach((el, i) => {
        const c = BURST_CARDS[i];
        const fx = innerWidth * c.x / 100, fy = innerHeight * c.y / 100;
        const sx = ox - fx, sy = oy - fy;                  // start, relative to the final spot
        const len = Math.hypot(sx, sy) || 1;
        // Control point: the middle of the path, pushed sideways to make an arc
        const cx = sx / 2 + (-sy / len) * c.arc * len, cy = sy / 2 + (sx / len) * c.arc * len;
        const frames = [];
        for (let k = 0; k <= BURST_STEPS; k++) {
            const u = k / BURST_STEPS, t = easeOutBack(u), m = 1 - t;
            // Quadratic curve from the start through the control point to the final spot (0, 0);
            // t goes a little past 1, so the card flies past its spot and settles back
            const x = m * m * sx + 2 * m * t * cx, y = m * m * sy + 2 * m * t * cy;
            const rot = c.tilt + c.spin * (1 - t);
            const scale = 0.1 + 0.9 * easeOutCubic(u);
            frames.push({
                transform: `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
                opacity: Math.min(1, u / 0.3).toFixed(3),
            });
        }
        el.animate(frames, { duration: c.fly, delay: c.delay, easing: 'linear', fill: 'both' });
    });
}

export function playIntro() {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const intro = document.createElement('div');
    intro.className = 'intro';
    intro.setAttribute('role', 'dialog');
    intro.setAttribute('aria-label', 'FlipCard opening');
    intro.innerHTML = `
        ${burstCardsHTML()}
        <div class="intro-rolodex-wrap"></div>
        <h1 class="intro-title">FlipCard<small>Turn the wheel, flip a card</small></h1>
    `;
    // Start a few cards ahead, so after the flips it settles on the C card (with D and B behind).
    // The flips run backwards through the drum: the top card falls forward over the axle as
    // one piece and lands on the cards hanging below, like a flip calendar. (Flipping forwards,
    // the card below swung up while the one above stayed, which looked like a card tearing.)
    // With 12 cards and 6 flips this is the same starting card as before, so the Rolodex looks
    // the same at rest.
    const cards = letterCards();
    const startFront = FLIP_STEPS.length % cards.length;
    const rolodex = createRolodex({ cards, front: startFront, className: 'rolo-intro', snapWrap: true });
    intro.querySelector('.intro-rolodex-wrap').appendChild(rolodex.el);
    // Until the opening starts it holds the grow's starting pose. (index.html already paints the
    // plain cream page before any script runs, see html.intro-pending in layout-rolodex.css.)
    if (!reduce) intro.classList.add('is-waiting');
    document.body.appendChild(intro);
    document.body.classList.add('intro-open');
    document.documentElement.classList.remove('intro-pending');   // the opening now covers the app

    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    let ended = false;
    let stopFlips = null;

    function end() {
        if (ended) return;
        ended = true;
        timers.forEach(clearTimeout);
        if (stopFlips) stopFlips();

        // Fly the big Rolodex into the small one in the sidebar, then fade the scene away
        const wrap = intro.querySelector('.intro-rolodex-wrap');
        const target = document.querySelector('#sideRolodex .rolo');
        const from = rolodex.el.getBoundingClientRect();
        intro.classList.add('show-title');
        if (target && !reduce && from.width) {
            const to = target.getBoundingClientRect();
            const scale = to.width / from.width;
            const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
            const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
            wrap.style.animation = 'none';
            wrap.animate([
                { transform: 'translateX(-50%) scale(1)' },
                { transform: `translateX(calc(-50% + ${dx}px)) translate(0, ${dy - from.height * (1 - scale) / 2}px) scale(${scale})` }
            ], { duration: FLY_MS, easing: 'cubic-bezier(0.6, 0, 0.3, 1)', fill: 'forwards' });
        }
        intro.classList.add('is-leaving');
        setTimeout(() => {
            intro.remove();
            // The sidebar's labels fade in now (0.35 s, "ease"), drawn frame by frame rather than
            // by a CSS opacity transition (see fadeInTabs in rolodex3d.js)
            const side = document.querySelector('#sideRolodex .rolo');
            if (side) fadeInTabs(side, 350);
            document.body.classList.remove('intro-open');
        }, reduce ? 350 : FLY_MS);
        intro.style.transitionDuration = (reduce ? 350 : FLY_MS) + 'ms';
    }

    if (reduce) {
        intro.classList.add('show-title');
        later(end, 900);
        return;
    }

    rolodex.el.classList.add('rolo-whir'); // tabs hidden from the start, so none flip around
    // The opening's clock starts only once the browser has painted: after the page's first
    // paint has reached the screen, plus two animation frames with the opening in place. On a
    // slow first load that paint can come late, and starting the clock earlier meant the Rolodex
    // first showed up half grown. Everything in start() (grow, bursting cards, flips, title,
    // exit) counts from that moment.
    afterFirstPaint(() => requestAnimationFrame(() => requestAnimationFrame(start)));


    function start() {
        if (ended) return;
        // Grow in, whir through the cards without stopping, show the name, then go to the app
        intro.classList.remove('is-waiting');
        intro.classList.add('is-playing');
        burstCards(intro);   // the cards burst out as the Rolodex starts to grow
        // The 6 flips are drawn frame by frame from one clock (the frame's own timestamp, counted
        // from the start of the opening). Each frame works out how far the drum has turned and
        // draws every card from that single number, so the falling card, its shading and the two
        // stacks always match, even when the machine is busy (for example while screen recording)
        // and frames are dropped or timers fire late. Same schedule as before: each card turn takes
        // exactly as long as the gap to the next one, so the motion never stops, and the last turn
        // eases out so the card settles instead of stopping abruptly.
        const clockStart = performance.now();
        const flipsEnd = WHIR_START_MS + FLIP_STEPS.reduce((a, b) => a + b, 0);
        function drumTurn(t) {                       // how many cards have turned at t ms
            let at = WHIR_START_MS;
            for (let i = 0; i < FLIP_STEPS.length; i++) {
                const ms = FLIP_STEPS[i];
                if (t < at + ms) {
                    const p = Math.max(0, (t - at) / ms);
                    return i + (i === FLIP_STEPS.length - 1 ? lastTurnEase(p) : p);
                }
                at += ms;
            }
            return FLIP_STEPS.length;
        }
        // After the flips the colour tabs fade in. The fade is drawn here too, frame by frame from
        // the same clock, instead of by a CSS opacity transition: an opacity transition puts each
        // tab on its own compositor layer inside the 3D drum, and Chrome then drew the card hanging
        // below the axle wrongly for the whole fade (a tall white strip beside a grey one, seen
        // in fullscreen and while screen recording).
        const tabs = [...rolodex.el.querySelectorAll('.rolo-tab')];
        let tabsShown = false, settled = false;
        function showTabs(opacity) {                  // opacity = null: done, back to the stylesheet
            if (opacity === null) {
                tabs.forEach(tab => { tab.style.opacity = '1'; tab.style.transition = 'none'; });
                rolodex.el.classList.remove('rolo-whir');
                rolodex.el.getBoundingClientRect();   // apply with no transition, then hand back
                tabs.forEach(tab => { tab.style.opacity = ''; tab.style.transition = ''; });
                tabsShown = true;
                return;
            }
            tabs.forEach(tab => { tab.style.transition = 'none'; tab.style.opacity = String(opacity); });
            rolodex.el.classList.remove('rolo-whir');
        }
        function drawFlips(now) {
            if (ended) return;
            const t = now - clockStart;
            if (t < flipsEnd) {
                rolodex.drawAt(startFront - drumTurn(t));
            } else {
                if (!settled) { rolodex.settle(startFront - FLIP_STEPS.length); settled = true; }
                const p = (t - flipsEnd) / TABS_FADE_MS;
                if (p >= 1) return showTabs(null);
                showTabs(tabsEase(p));
            }
            requestAnimationFrame(drawFlips);
        }
        stopFlips = () => {                           // the opening ends: put the drum at its last card
            rolodex.settle(startFront - FLIP_STEPS.length);
            if (!tabsShown) showTabs(null);
        };
        requestAnimationFrame(drawFlips);
        later(() => intro.classList.add('show-title'), TITLE_AT_MS);
        later(end, END_AT_MS);
    }
}
