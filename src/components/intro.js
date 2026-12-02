// Opening animation: on a plain cream background a Rolodex grows in the middle of the
// screen while six white cards burst out of it, flips a few cards, shows "FlipCard", then shrinks into its place in the
// sidebar and the app appears. Click, Esc, Enter or "Skip" ends it early.
import { createRolodex, letterCards } from './rolodex3d.js';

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
        <button type="button" class="intro-skip">Skip ›</button>
    `;
    // Start a few cards back, so after the flips it settles on the C card (with D and B behind)
    const cards = letterCards();
    const startFront = (cards.length - FLIP_STEPS.length % cards.length) % cards.length;
    const rolodex = createRolodex({ cards, front: startFront, className: 'rolo-intro' });
    intro.querySelector('.intro-rolodex-wrap').appendChild(rolodex.el);
    document.body.appendChild(intro);
    document.body.classList.add('intro-open');

    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    let ended = false;

    function end() {
        if (ended) return;
        ended = true;
        timers.forEach(clearTimeout);
        document.removeEventListener('keydown', onKey);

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
            document.body.classList.remove('intro-open');
        }, reduce ? 350 : FLY_MS);
        intro.style.transitionDuration = (reduce ? 350 : FLY_MS) + 'ms';
    }

    function onKey(e) {
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') end();
    }
    intro.addEventListener('click', end);
    document.addEventListener('keydown', onKey);

    if (reduce) {
        intro.classList.add('show-title');
        later(end, 900);
        return;
    }

    // Grow in, whir through the cards without stopping, show the name, then go to the app
    requestAnimationFrame(() => {
        intro.classList.add('is-playing');
        burstCards(intro);   // the cards burst out as the Rolodex starts to grow
    });
    rolodex.el.classList.add('rolo-whir'); // tabs hidden from the start, so none flip around
    let at = WHIR_START_MS;
    FLIP_STEPS.forEach((ms, i) => {
        later(() => {
            // Each card turn takes exactly as long as the gap to the next one, so the motion never stops;
            // the last turn eases out so the card settles instead of stopping abruptly
            rolodex.el.style.setProperty('--whir-ms', ms + 'ms');
            rolodex.el.style.setProperty('--whir-ease', i === FLIP_STEPS.length - 1 ? 'cubic-bezier(0.25, 0.6, 0.35, 1)' : 'linear');
            rolodex.flipNext();
        }, at);
        at += ms;
    });
    later(() => rolodex.el.classList.remove('rolo-whir'), at);
    later(() => intro.classList.add('show-title'), TITLE_AT_MS);
    later(end, END_AT_MS);
}
