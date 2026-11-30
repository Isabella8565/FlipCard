// Scan loading animation: a small Rolodex in thin lines, its cards flipping vertically
// around the horizontal axle, like the opening. The front card tips up and over to the
// back, and the next card swings up from below, moving out of and back into the screen.
// Static parts (frame, axle, knobs, base) are a line drawing in SVG; the cards are thin
// outlined rectangles turned in 3D with CSS (see theme-premium.css, .rolodex-loader).

const CARDS = 6;            // cards in the loop; one flips every 0.4 s
const CYCLE_S = 2.4;

export function rolodexLoader(size = '') {
    const flipping = Array.from({ length: CARDS }, (_, i) =>
        `<span class="rl-card" style="animation-delay:-${(i * CYCLE_S / CARDS).toFixed(2)}s"><span class="rl-slot"></span><span class="rl-slot"></span><span class="rl-line"></span><span class="rl-line"></span></span>`
    ).join('');
    return `
        <span class="rolodex-loader ${size}" role="img" aria-label="Rolodex cards flipping">
            <svg class="rl-lines" viewBox="0 0 120 100" fill="none" aria-hidden="true">
                <path d="M26 72 V24 Q26 18 32 18 H88 Q94 18 94 24 V72" fill="none" stroke="#5b4a33" stroke-width="1.2"/>
                <line x1="26" y1="46" x2="94" y2="46" stroke="#5b4a33" stroke-width="1.2"/>
                <path d="M16 93 L22 72 H98 L104 93 Z" fill="#fffdf4" stroke="#2f4a34" stroke-width="1.4" stroke-linejoin="round"/>
                <text x="60" y="87" text-anchor="middle" font-size="5.6" letter-spacing="1.6" fill="#5b4a33" font-family="Helvetica, Arial, sans-serif">ROLODEX</text>
            </svg>
            <span class="rl-drum">
                <span class="rl-card rl-still" style="--a:24deg"><span class="rl-slot"></span><span class="rl-slot"></span></span>
                <span class="rl-card rl-still" style="--a:12deg"><span class="rl-slot"></span><span class="rl-slot"></span></span>
                ${flipping}
            </span>
            <svg class="rl-knobs" viewBox="0 0 120 100" fill="none" aria-hidden="true">
                <circle cx="17" cy="46" r="8" fill="#fffdf4" stroke="#2f4a34" stroke-width="1.4"/>
                <circle cx="17" cy="46" r="3" fill="none" stroke="#2f4a34" stroke-width="1.2"/>
                <circle cx="103" cy="46" r="8" fill="#fffdf4" stroke="#2f4a34" stroke-width="1.4"/>
                <circle cx="103" cy="46" r="3" fill="none" stroke="#2f4a34" stroke-width="1.2"/>
            </svg>
        </span>`;
}
