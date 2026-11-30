// Opening animation: a warm afternoon desk, a Rolodex grows in the middle of the
// screen, flips a few cards, shows "FlipCard", then shrinks into its place in the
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

// ---------- Scene: warm paper wall, one sunbeam, a framed picture, a small plant, a desk ----------

// A framed picture: thin wood frame, cream mat, a calm abstract print (mustard sun,
// muted teal hills, one thin horizon line), hung from a thin wire
const FRAMED_PICTURE = `
    <div class="intro-art">
        <svg class="intro-art-wire" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
            <path d="M20 20 L50 2 L80 20" fill="none" stroke="#7a5432" stroke-width="0.8" vector-effect="non-scaling-stroke"/>
            <circle cx="50" cy="2" r="1.6" fill="#7a5432"/>
        </svg>
        <div class="intro-art-frame">
            <svg class="intro-art-print" viewBox="0 0 80 100" aria-hidden="true">
                <rect width="80" height="100" fill="#f3e8d2"/>
                <circle cx="52" cy="38" r="13" fill="#d9a62e" opacity="0.9"/>
                <path d="M0 70 Q20 54 40 64 T80 58 V100 H0 Z" fill="#4f8a86" opacity="0.85"/>
                <path d="M0 80 Q26 68 52 78 T80 74 V100 H0 Z" fill="#3a6b68" opacity="0.9"/>
                <line x1="6" y1="64" x2="74" y2="64" stroke="#5b3a1e" stroke-width="0.4" opacity="0.5"/>
            </svg>
        </div>
    </div>`;

// A small plant in a muted teal pot: clean vector leaves with thin midribs
const PLANT = `
    <div class="intro-plant" aria-hidden="true">
        <svg viewBox="0 0 120 200">
            <ellipse cx="60" cy="197" rx="38" ry="3.5" fill="rgba(60,38,18,0.22)"/>
            <g class="intro-plant-leaves">
                <path d="M60 140 C 52 110, 40 80, 30 50 C 46 70, 60 100, 60 140 Z" fill="#6f8f6b"/>
                <path d="M60 140 C 62 100, 66 58, 63 18 C 75 56, 72 104, 60 140 Z" fill="#587a5a"/>
                <path d="M60 140 C 70 112, 86 90, 102 68 C 93 96, 77 120, 60 140 Z" fill="#7d9b74"/>
                <path d="M60 140 C 47 126, 30 118, 12 112 C 32 106, 51 118, 60 140 Z" fill="#86a27c"/>
                <path d="M60 140 C 74 128, 92 125, 110 122 C 93 114, 72 118, 60 140 Z" fill="#6a8a66"/>
                <path d="M60 140 C 56 120, 50 102, 45 84 C 57 98, 62 118, 60 140 Z" fill="#93ad88"/>
                <g fill="none" stroke="#3f5a41" stroke-width="0.7" stroke-linecap="round" opacity="0.55">
                    <path d="M60 140 Q 47 96 31 52"/><path d="M60 140 Q 66 80 63 20"/>
                    <path d="M60 140 Q 80 104 101 70"/><path d="M60 140 Q 36 118 13 112"/>
                    <path d="M60 140 Q 86 124 109 122"/>
                </g>
            </g>
            <path d="M31 140 H89 L84 194 Q60 198 36 194 Z" fill="#4f8a86"/>
            <path d="M31 140 H60 V197 Q46 197 36 194 Z" fill="#5e9894"/>
            <rect x="28" y="135" width="64" height="8" rx="2" fill="#5a9692"/>
            <line x1="33" y1="152" x2="87" y2="152" stroke="#d9a62e" stroke-width="1" opacity="0.7"/>
        </svg>
    </div>`;

// Dust motes inside the sunbeam, at fixed spots so every opening looks the same
function dustMotes() {
    const motes = [
        [22, 12, 3, 7.5], [38, 18, 2, 9], [55, 9, 2.5, 8], [70, 24, 1.8, 10], [30, 32, 2.2, 8.5],
        [48, 38, 3, 7], [64, 44, 1.6, 9.5], [80, 36, 2.4, 8], [26, 52, 1.8, 10.5], [42, 58, 2.6, 7.8],
        [58, 63, 2, 9.2], [74, 56, 2.8, 8.4], [34, 74, 2, 9.8], [52, 80, 1.6, 8.8], [68, 72, 2.4, 7.6],
        [46, 90, 2, 9]
    ];
    return motes.map(([x, y, size, dur], i) =>
        `<span style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-duration:${dur}s,${(dur / 2.6).toFixed(1)}s;animation-delay:-${(i * 0.7).toFixed(1)}s,-${(i * 0.4).toFixed(1)}s"></span>`
    ).join('');
}

export function playIntro() {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const intro = document.createElement('div');
    intro.className = 'intro';
    intro.setAttribute('role', 'dialog');
    intro.setAttribute('aria-label', 'FlipCard opening');
    intro.innerHTML = `
        <div class="intro-wall"></div>
        ${FRAMED_PICTURE}
        <div class="intro-desk"></div>
        <div class="intro-desk-light"></div>
        ${PLANT}
        <div class="intro-beam"><div class="intro-beam-light"></div><div class="intro-dust">${dustMotes()}</div></div>
        <div class="intro-grain"></div>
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
    requestAnimationFrame(() => intro.classList.add('is-playing'));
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
