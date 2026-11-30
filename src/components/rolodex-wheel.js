// A small Rolodex drawing: cards fanned around a hub, on a fixed stand.
// The cards group (.wheel-cards) is what CSS rotates.
export function rolodexWheel(extraClass = '', label = 'Rolodex wheel turning') {
    const cards = Array.from({ length: 10 }, (_, i) =>
        `<rect x="29" y="8" width="6" height="16" rx="1.5" fill="#fffdf4" stroke="#5b4a33" stroke-width="1.2" transform="rotate(${i * 36} 32 30)"/>`).join('');
    return `
        <svg class="rolodex-wheel ${extraClass}" viewBox="0 0 64 64" role="img" aria-label="${label}">
            <path d="M14 58 L22 40 M50 58 L42 40" stroke="#2f4a34" stroke-width="4" stroke-linecap="round"/>
            <rect x="10" y="56" width="44" height="5" rx="2.5" fill="#2f4a34"/>
            <g class="wheel-cards">${cards}</g>
            <circle cx="32" cy="30" r="5" fill="#2f4a34"/>
        </svg>`;
}
