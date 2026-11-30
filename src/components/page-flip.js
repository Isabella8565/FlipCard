// Page switch between Scan, Contacts, Follow-up and Events: a gentle 350 ms fade.
//
// switchPage(container, render): `render` is the router's normal "clear and draw the
// page" step. The old page's content fades out (150 ms), `render` draws the new page,
// and its content fades in (200 ms). Only the content inside the card fades; the card
// itself stays in place, so nothing flashes. With reduced motion it is instant.
const FADE_OUT_MS = 150;
const FADE_IN_MS = 200;     // 350 ms in total
let running = [];           // animations in progress
let pendingRender = null;   // the latest page waiting to be drawn
let outTimer = null;

function reduceMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function stopRunning() {
    running.forEach(a => a.cancel());
    running = [];
}
function fade(container, from, to, duration) {
    running = [...container.children].map(el =>
        el.animate([{ opacity: from }, { opacity: to }], { duration, easing: 'ease-in-out', fill: 'forwards' }));
}

export function switchPage(container, render) {
    if (!container || reduceMotion() || !container.animate) {
        clearTimeout(outTimer); outTimer = null; pendingRender = null;
        stopRunning();
        render();
        return;
    }
    // A second click while the old page is fading out: just draw the newest page
    pendingRender = render;
    if (outTimer) return;
    stopRunning();
    fade(container, 1, 0, FADE_OUT_MS);
    outTimer = setTimeout(() => {
        outTimer = null;
        const draw = pendingRender;
        pendingRender = null;
        stopRunning();
        draw();
        fade(container, 0, 1, FADE_IN_MS);
        const finished = running;
        Promise.all(finished.map(a => a.finished)).then(() => {
            // Drop the kept end state so the page behaves exactly as before
            if (running === finished) stopRunning();
        }).catch(() => {});
    }, FADE_OUT_MS);
}
