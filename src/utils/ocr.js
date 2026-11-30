// Real OCR for business cards, running fully in the browser with Tesseract.js.
// The library, its WebAssembly engine and the English language data are served
// from this project (public/vendor/tesseract), so no image or text leaves the browser
// and no account or API key is needed.
//
// Pipeline:
//   1. prepareImage: grayscale, flatten shadows and glare, stretch contrast, straighten tilt
//   2. Tesseract reads words with their boxes and confidence
//   3. buildLines: words -> text lines, split at column gaps, logo noise dropped
//   4. parseCardLines: pick each field by pattern, position and font size

// Next to index.html, so it works at / (localhost) and at /<repo>/ (GitHub Pages)
const VENDOR = new URL('public/vendor/tesseract/', document.baseURI).href;

let libraryPromise = null;
let workerPromise = null;
let progressListener = null;

// Load tesseract.min.js once (it defines window.Tesseract)
function loadLibrary() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!libraryPromise) {
        libraryPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = VENDOR + 'tesseract.min.js';
            script.onload = () => resolve(window.Tesseract);
            script.onerror = () => {
                libraryPromise = null;
                reject(new Error('Could not load the OCR library.'));
            };
            document.head.appendChild(script);
        });
    }
    return libraryPromise;
}

// One worker is created on first use and reused for every scan
async function getWorker() {
    if (!workerPromise) {
        workerPromise = (async () => {
            const Tesseract = await loadLibrary();
            const worker = await Tesseract.createWorker('eng', 1, {
                workerPath: VENDOR + 'worker.min.js',
                corePath: VENDOR + 'core',
                langPath: VENDOR + 'lang',
                workerBlobURL: false,
                logger: m => progressListener && progressListener(m)
            });
            return worker; // page segmentation mode is set per pass in recognizeCard
        })().catch(error => {
            workerPromise = null;
            throw error;
        });
    }
    return workerPromise;
}

// ---------- 1. Image preprocessing ----------

function loadImage(dataUrl) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not read the image. Try a JPG or PNG photo.'));
        img.src = dataUrl;
    });
}

function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
}

// Luminance of every pixel, 0..255
function toGray(ctx, w, h) {
    const { data } = ctx.getImageData(0, 0, w, h);
    const gray = new Float32Array(w * h);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
        gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    }
    return gray;
}

function grayToCanvas(gray, w, h) {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
        const v = gray[i] < 0 ? 0 : gray[i] > 255 ? 255 : gray[i];
        img.data[p] = img.data[p + 1] = img.data[p + 2] = v;
        img.data[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
}

// Max filter (keeps the light paper, removes dark text strokes) on a small grid
function maxFilter(src, w, h, r) {
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let m = 0;
            for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, src[y * w + k]);
            tmp[y * w + x] = m;
        }
    }
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let m = 0;
            for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, tmp[k * w + x]);
            out[y * w + x] = m;
        }
    }
    return out;
}

// Flatten uneven light: estimate the paper brightness at every point (text removed,
// heavily smoothed) and divide by it. Shadows and glare become even white paper,
// and dark text stays dark. Then stretch the contrast to the full 0..255 range.
function flattenLighting(gray, w, h) {
    const step = Math.max(4, Math.round(Math.max(w, h) / 120)); // background grid cell size
    const sw = Math.ceil(w / step), sh = Math.ceil(h / step);
    const small = new Float32Array(sw * sh);
    for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
            let sum = 0, n = 0;
            for (let yy = y * step; yy < Math.min(h, (y + 1) * step); yy++) {
                for (let xx = x * step; xx < Math.min(w, (x + 1) * step); xx++) { sum += gray[yy * w + xx]; n++; }
            }
            small[y * sw + x] = sum / n;
        }
    }
    const background = maxFilter(small, sw, sh, 3);
    // Smooth the background and scale it up to full size with the browser's bilinear filter
    const bgSmall = grayToCanvas(background, sw, sh);
    const bgFull = makeCanvas(w, h);
    const bctx = bgFull.getContext('2d');
    bctx.filter = `blur(${Math.max(2, step)}px)`;
    bctx.imageSmoothingEnabled = true;
    bctx.drawImage(bgSmall, 0, 0, w, h);
    const bg = toGray(bctx, w, h);

    const flat = new Float32Array(w * h);
    for (let i = 0; i < flat.length; i++) flat[i] = Math.min(255, (gray[i] / Math.max(bg[i], 1)) * 255);

    // Contrast stretch between the 1st and 99th percentile
    const hist = new Uint32Array(256);
    for (let i = 0; i < flat.length; i++) hist[flat[i] | 0]++;
    const pick = q => { let acc = 0; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= q * flat.length) return v; } return 255; };
    const lo = pick(0.01), hi = Math.max(lo + 1, pick(0.99));
    for (let i = 0; i < flat.length; i++) {
        const v = (flat[i] - lo) / (hi - lo);
        flat[i] = 255 * Math.min(1, Math.max(0, v));
    }
    return flat;
}

// Find the tilt: rotate a small black-and-white copy and keep the angle where the
// text rows line up best (rows alternate sharply between ink and paper).
function detectSkew(gray, w, h) {
    const scale = Math.min(1, 500 / Math.max(w, h));
    const sw = Math.round(w * scale), sh = Math.round(h * scale);
    const small = makeCanvas(sw, sh);
    small.getContext('2d').drawImage(grayToCanvas(gray, w, h), 0, 0, sw, sh);
    const sg = toGray(small.getContext('2d'), sw, sh);
    const ink = [];
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (sg[y * sw + x] < 128) ink.push(x - sw / 2, y - sh / 2);
    if (ink.length < 50) return 0;
    const score = (deg) => {
        const a = deg * Math.PI / 180, sin = Math.sin(a), cos = Math.cos(a);
        const rows = new Float32Array(sh * 2);
        for (let i = 0; i < ink.length; i += 2) {
            const r = Math.round(ink[i] * sin + ink[i + 1] * cos + sh);
            if (r >= 0 && r < rows.length) rows[r]++;
        }
        let s = 0;
        for (let r = 1; r < rows.length; r++) s += (rows[r] - rows[r - 1]) ** 2;
        return s;
    };
    let best = 0, bestScore = -1;
    for (let d = -15; d <= 15; d += 1) { const s = score(d); if (s > bestScore) { bestScore = s; best = d; } }
    for (let d = best - 1; d <= best + 1; d += 0.25) { const s = score(d); if (s > bestScore) { bestScore = s; best = d; } }
    return best;
}

function rotate(canvas, deg) {
    if (Math.abs(deg) < 0.3) return canvas;
    const a = deg * Math.PI / 180;
    const w = canvas.width, h = canvas.height;
    const nw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a));
    const nh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
    const out = makeCanvas(nw, nh);
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(a);
    ctx.drawImage(canvas, -w / 2, -h / 2);
    return out;
}

// Gamma > 1 darkens faint gray text; different cards need different amounts
function applyGamma(flat, gamma) {
    const out = new Float32Array(flat.length);
    for (let i = 0; i < flat.length; i++) out[i] = 255 * (flat[i] / 255) ** gamma;
    return out;
}

// Prepare the photo once: scale, grayscale, flatten lighting, stretch contrast, find tilt.
// Returns variant(gamma) -> straightened canvas, so every OCR pass shares the same geometry.
export async function prepareImage(dataUrl, { target = 2400 } = {}) {
    const img = await loadImage(dataUrl);
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    // Text must be big enough for OCR: scale the long side to about 2400 px
    const scale = Math.min(5, Math.max(0.5, target / Math.max(iw, ih, 1)));
    const w = Math.round(iw * scale), h = Math.round(ih * scale);
    const base = makeCanvas(w, h);
    const ctx = base.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);

    const flat = flattenLighting(toGray(ctx, w, h), w, h);
    const tilt = detectSkew(applyGamma(flat, 1.4), w, h);
    return {
        tilt,
        // Rotating by the opposite angle makes the text rows horizontal
        variant: (gamma = 1.4) => rotate(grayToCanvas(applyGamma(flat, gamma), w, h), tilt)
    };
}

// ---------- 2 and 3. OCR and line building ----------

// Words -> lines. Tesseract can join text from two columns into one line (a logo on the
// left and the name on the right), so a line is split wherever the gap between words is
// much wider than the text height. Pieces that are mostly low-confidence noise (logo
// shapes read as letters) are dropped.
export function buildLines(blocks) {
    const words = [];
    (blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => {
        const lineWords = (l.words || []).filter(wd => wd.text && wd.text.trim());
        if (lineWords.length) words.push(lineWords);
    })));

    const segments = [];
    words.forEach(lineWords => {
        const heights = lineWords.map(wd => wd.bbox.y1 - wd.bbox.y0).sort((a, b) => a - b);
        const h = heights[Math.floor(heights.length / 2)] || 1;
        let current = [];
        const flush = () => {
            if (!current.length) return;
            const text = current.map(wd => wd.text).join(' ').replace(/\s+/g, ' ').trim();
            const conf = current.reduce((s, wd) => s + wd.confidence, 0) / current.length;
            const hs = current.map(wd => wd.bbox.y1 - wd.bbox.y0).sort((a, b) => a - b);
            segments.push({
                text,
                conf,
                height: hs[Math.floor(hs.length / 2)],
                x0: Math.min(...current.map(wd => wd.bbox.x0)),
                y0: Math.min(...current.map(wd => wd.bbox.y0)),
                x1: Math.max(...current.map(wd => wd.bbox.x1)),
                y1: Math.max(...current.map(wd => wd.bbox.y1))
            });
            current = [];
        };
        lineWords.forEach((wd, i) => {
            // Normal word spacing is well under half the text height; a gap of 1.5x is another column
            if (i > 0 && wd.bbox.x0 - lineWords[i - 1].bbox.x1 > 1.5 * h) flush();
            // Icons and decorations are read as symbols such as "§" or "©": drop words
            // with no letter or digit (keep joiners like "&", "/", "-", "+")
            if (/[A-Za-z0-9\u00C0-\u024F@]/.test(wd.text) || /^[&\/+\-–]$/.test(wd.text.trim())) current.push(wd);
        });
        flush();
    });

    // Sparse mode can cut one printed line into pieces (for example at the dots of a
    // website). Rejoin pieces on the same row that are close together.
    segments.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    for (let i = 0; i < segments.length; i++) {
        for (let j = i + 1; j < segments.length; j++) {
            const a = segments[i], b = segments[j];
            if (!a || !b) continue;
            const sameRow = Math.abs((a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2) < 0.4 * Math.min(a.height, b.height)
                && Math.abs(a.height - b.height) < 0.35 * Math.max(a.height, b.height);
            const [left, right] = a.x0 <= b.x0 ? [a, b] : [b, a];
            const gap = right.x0 - left.x1;
            if (sameRow && gap >= -0.2 * a.height && gap < 1.2 * Math.max(a.height, b.height)) {
                segments[i] = {
                    text: left.text + ' ' + right.text,
                    conf: (left.conf * left.text.length + right.conf * right.text.length) / (left.text.length + right.text.length),
                    height: Math.max(left.height, right.height),
                    x0: left.x0, x1: Math.max(left.x1, right.x1),
                    y0: Math.min(left.y0, right.y0), y1: Math.max(left.y1, right.y1)
                };
                segments[j] = null;
                j = i; // look again with the longer piece
            }
        }
    }

    return segments
        .filter(Boolean)
        .filter(s => s.text)
        .filter(s => {
            const letters = (s.text.match(/[A-Za-z0-9@\u00C0-\u024F]/g) || []).length;
            if (letters < 2) return false;                       // punctuation-only noise
            if (s.conf < 35) return false;                       // mostly unreadable
            if (s.conf < 60 && letters <= 4 && !/\d{3}/.test(s.text)) return false; // short logo fragments
            return true;
        })
        .sort((a, b) => (Math.abs(a.y0 - b.y0) < 0.5 * Math.min(a.height, b.height) ? a.x0 - b.x0 : a.y0 - b.y0));
}

// Several OCR passes over the same straightened image. No single setting reads every
// card best: faint gray text needs stronger contrast, and Tesseract's "sparse text" mode
// separates columns well but sometimes breaks a line into pieces, while "single block"
// mode keeps lines whole. The passes are merged line by line (mergePasses).
const PASSES = [
    { gamma: 1.4, psm: '11' },
    { gamma: 2.0, psm: '6' },
    { gamma: 2.0, psm: '11' }
];

const similar = (a, b) => {
    const x = a.toLowerCase().replace(/[^a-z0-9@.]/g, ''), y = b.toLowerCase().replace(/[^a-z0-9@.]/g, '');
    if (!x || !y) return false;
    if (x === y) return true;
    // Levenshtein ratio >= 0.85
    const m = x.length, n = y.length;
    if (Math.abs(m - n) > 0.15 * Math.max(m, n)) return false;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
        const cur = [i];
        for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
        prev = cur;
    }
    return prev[n] <= 0.15 * Math.max(m, n);
};

const overlaps = (a, b) => {
    const v = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    const hx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    return v > 0.5 * Math.min(a.y1 - a.y0, b.y1 - b.y0) && hx > 0;
};

// Keep, for each place on the card, the line that other passes agree with, that is
// readable, and that covers the most of the line (not a fragment).
export function mergePasses(passLines) {
    const all = passLines.flatMap((lines, pass) => lines.map(l => ({ ...l, pass })));
    const key = t => t.toLowerCase().replace(/[^a-z0-9@.]/g, '');
    all.forEach(l => {
        const rivals = all.filter(o => o.pass !== l.pass && overlaps(l, o));
        const own = key(l.text);
        // Agreement from each other pass: how much of this line's text that pass also read,
        // either as the same line or as pieces of it. (A short fragment that merely appears
        // inside a longer reading gets no credit, or fragments would beat whole lines.)
        let agree = 0;
        new Set(rivals.map(o => o.pass)).forEach(pass => {
            let covered = 0;
            rivals.filter(o => o.pass === pass).forEach(o => {
                const other = key(o.text);
                if (!other || !own) return;
                if (similar(o.text, l.text)) covered = own.length;
                else if (own.includes(other)) covered += other.length;
            });
            agree += Math.min(1, covered / Math.max(own.length, 1));
        });
        const widest = Math.max(l.x1 - l.x0, ...rivals.map(o => o.x1 - o.x0));
        // Majority vote: an exact same reading from other passes is strong evidence
        const sameReading = new Set(rivals.filter(o => key(o.text) === own).map(o => o.pass)).size;
        l.score = l.conf / 100 + 0.7 * agree + 0.5 * sameReading + 1.0 * ((l.x1 - l.x0) / widest);
    });
    const kept = [];
    all.sort((a, b) => b.score - a.score).forEach(l => {
        if (!kept.some(k => overlaps(k, l))) kept.push(l);
    });
    return kept.sort((a, b) => (Math.abs(a.y0 - b.y0) < 0.5 * Math.min(a.height, b.height) ? a.x0 - b.x0 : a.y0 - b.y0));
}

// Read the text on a card image. onProgress gets { status, progress (0..1) }.
export async function recognizeCard(dataUrl, onProgress) {
    progressListener = null;
    try {
        onProgress && onProgress({ status: 'loading OCR engine', progress: 0 });
        const worker = await getWorker();
        onProgress && onProgress({ status: 'preparing image', progress: 0 });
        const { variant, tilt } = await prepareImage(dataUrl);
        const passLines = [];
        let confidence = 0;
        for (let i = 0; i < PASSES.length; i++) {
            const { gamma, psm } = PASSES[i];
            // Spread Tesseract's per-pass progress over the whole bar
            progressListener = m => onProgress && onProgress({
                status: m.status,
                progress: m.status === 'recognizing text' ? (i + (m.progress || 0)) / PASSES.length : 0
            });
            await worker.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' });
            const { data } = await worker.recognize(variant(gamma), {}, { text: true, blocks: true });
            passLines.push(buildLines(data.blocks));
            confidence = Math.max(confidence, data.confidence || 0);
        }
        const lines = mergePasses(passLines);
        return { text: lines.map(l => l.text).join('\n'), lines, tilt, confidence };
    } finally {
        progressListener = null;
    }
}

// ---------- 4. Turning lines into fields ----------

const TITLE_RE = /^(dr|mr|mrs|ms|miss|mx|prof|msc|ma|mba|phd|ing|eng|lic|sir)[.,]?\s+/i;
// Legal-form suffixes and organisation words (general, not tied to any card)
const COMPANY_RE = /\b(inc|incorporated|ltd|limited|llc|llp|lp|plc|gmbh|ag|kg|sa|s\.a|sas|sarl|sl|s\.l|srl|spa|s\.p\.a|bv|b\.v|nv|n\.v|oy|ab|as|a\/s|kk|k\.k|pty|pvt|corp|corporation|co|company|group|holdings|school|university|college|institute|academy|hospital|clinic|bank|association|foundation|society|agency|studio|center|centre|laborator(?:y|ies)|labs?|technologies|systems|solutions|innovations|industries|international|consulting|partners|unit|department|ministry)\b\.?/i;
// Job title words, matched case-insensitively ("store manager", "Director", "coffee master")
const ROLE_RE = /\b(manager|management|director|officer|president|vice[- ]president|vp|svp|evp|head|lead|leader|chief|ceo|cto|cfo|coo|cmo|cio|cso|founder|co-?founder|owner|partner|principal|chair(?:man|woman|person)?|consultant|specialist|analyst|scientist|researcher|engineer|developer|designer|architect|programmer|technician|professor|lecturer|teacher|instructor|tutor|dean|doctor|physician|surgeon|nurse|pharmacist|dentist|attorney|lawyer|counsel|accountant|auditor|advisor|adviser|agent|broker|representative|rep|executive|administrator|admin|coordinator|supervisor|associate|assistant|secretary|treasurer|editor|writer|journalist|producer|curator|chef|barista|master|sales|marketing|intern|trainee|ambassador|strategist|planner|buyer|recruiter)\b/i;
// "label:" prefixes that come before a value
const LABEL_RE = /^\s*(e-?mail|mail|tel(?:ephone)?|phone|ph|mobile|mob|cell|cel|whatsapp|wa|tg|telegram|office|direct|fax|web(?:site)?|url|www|t|m|f|o|p|e|w)(?:\s*\/\s*[a-z]{1,10})*\s*[:.]?\s+/i;
const EMAIL_RE = /[A-Za-z0-9._%+-]+\s?@\s?[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?(?:[li1]{0,2}n?kedin)\.com\/?in\/([A-Za-z0-9_-]+)/i;
const WEBSITE_RE = /\b(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|edu|gov|info|biz|io|co|ai|app|dev|[a-z]{2})(?:\.[a-z]{2})?(?:\/[^\s]*)?/i;
const PHONE_RE = /[(+]{0,2}\+?\d[\d\s().-]{5,}\d/g;
const PHONE_LABEL_RE = /\b(tel|telephone|phone|ph|mobile|mob|cell|cel|office|direct|fax|whatsapp|wa|tg|[tmfo])\b\.?\s*:?/gi;
const ADDRESS_RE = /\b(address|addr|street|st|road|rd|avenue|ave|av|blvd|boulevard|lane|ln|drive|dr|suite|ste|unit|floor|fl|building|bldg|room|rm|plaza|district|province|city|po box|zip|postcode)\b\.?/i;
const NAME_PARTICLES = /^(de|del|della|der|den|di|da|das|do|dos|du|la|le|van|von|bin|binti|al|el|y|e)$/i;

const clean = line => line.replace(/[|_~=«»“”"`]+/g, ' ').replace(/\s+/g, ' ').trim();
const stripLabel = line => line.replace(LABEL_RE, '').trim();

function localDate() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// A date printed on the card, as YYYY-MM-DD (rare on cards)
function findDate(text) {
    const iso = text.match(/\b(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})\b/);
    if (iso) {
        const [, y, m, d] = iso;
        if (+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return '';
}

// 2 to 4 words of letters, each starting with a capital (or all caps), particles allowed
function nameShape(text) {
    const bare = text.replace(TITLE_RE, '');
    if (/[\d@:\/\\()&]/.test(bare)) return false;
    const words = bare.split(/\s+/).filter(Boolean);
    const core = words.filter(w => !NAME_PARTICLES.test(w));
    if (core.length < 2 || words.length > 4) return false;
    return core.every(w => /^[A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u024F'’.-]*$/.test(w));
}

// Parse lines into { name, company, role, phones[], emails[], phone, email, linkedInUrl, website, meetingDate }.
// `input` is either the line objects from recognizeCard (with position and size) or plain text.
export function parseCardText(input) {
    const lines = (typeof input === 'string' ? input.split(/\r?\n/).map((text, i) => ({ text, y0: i, height: 1, conf: 90 })) : input)
        .map(l => ({ ...l, text: clean(l.text) }))
        .filter(l => l.text.length > 1);
    // A label printed apart from its value ("EMAIL      name@x.com", "F  408 984 2341") can be
    // read as two pieces. Join a label-only piece with the piece to its right on the same row.
    const LABEL_ONLY = /^(e-?mail|mail|tel(?:ephone)?|phone|ph|mobile|mob|cell|cel|office|direct|fax|web(?:site)?|url|[tmfoepw])[:.]?$/i;
    for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (!l || l.x0 === undefined || !LABEL_ONLY.test(l.text)) continue;
        const right = lines
            .map((o, j) => ({ o, j }))
            .filter(({ o, j }) => o && j !== i && o.x0 > l.x0 && Math.abs((o.y0 + o.y1) / 2 - (l.y0 + l.y1) / 2) < 0.5 * Math.max(l.height, o.height))
            .sort((a, b) => a.o.x0 - b.o.x0)[0];
        if (right && right.o.x0 - l.x1 < 8 * l.height) {
            lines[i] = { ...l, text: l.text + ' ' + right.o.text, x1: right.o.x1, conf: Math.min(l.conf, right.o.conf) };
            lines[right.j] = null;
        }
    }
    for (let i = lines.length - 1; i >= 0; i--) if (!lines[i]) lines.splice(i, 1);
    const used = new Set();
    const allText = lines.map(l => l.text).join('\n');

    // Emails, LinkedIn and website: found by their patterns
    const emails = [];
    let linkedInUrl = '';
    let website = '';
    lines.forEach((l, i) => {
        const compact = l.text.replace(/\s+/g, '');
        const li = compact.match(LINKEDIN_RE);
        if (!linkedInUrl && li) {
            linkedInUrl = 'https://linkedin.com/in/' + li[1];
            used.add(i);
            return;
        }
        // OCR often turns the last dot of an email into a space or comma ("example de", "example, com")
        const repaired = l.text.replace(/(@[A-Za-z0-9.-]+?)\s*[ ,]\s*(com|net|org|de|co|io|uk|fr|cn|cu|jp|edu|gov|info|biz)\b/gi, '$1.$2');
        const found = repaired.match(EMAIL_RE) || [];
        found.forEach(e => {
            const email = e.replace(/\s+/g, '');
            if (!emails.some(x => x.toLowerCase() === email.toLowerCase())) emails.push(email);
        });
        if (found.length) { used.add(i); return; }
        // Websites printed in small caps are often read with spaces for dots
        let rest = stripLabel(l.text);
        if (/^w{3}\b/i.test(rest)) rest = rest.replace(/[\s.]+/g, '.');
        rest = rest.replace(/\s+/g, '');
        const site = rest.match(WEBSITE_RE);
        if (!website && site && (/^(https?:\/\/|www\.)/i.test(site[0]) || /\.(com|net|org)\b/i.test(site[0])) && !/\d{4,}/.test(site[0])) {
            website = site[0].replace(/[.,;]+$/, '').toLowerCase();
            used.add(i);
        }
    });

    // Phones: every number on the card. A line can hold several ("Tel ... Mobile ...",
    // "+1 555 1234 / +1 555 5678"). Fax numbers are skipped, and dates and street
    // addresses are not phones.
    const phones = [];
    lines.forEach((l, i) => {
        if (used.has(i) || /linkedin|@/i.test(l.text)) return;
        const labelled = /^\s*(tel|telephone|phone|ph|mobile|mob|cell|cel|office|direct|whatsapp|t|m|o|p)\b/i.test(l.text);
        if (!labelled && ADDRESS_RE.test(l.text)) return;
        const parts = l.text
            .replace(PHONE_LABEL_RE, '\n$&')
            .split(/\n|\s[\/|]\s|(?<=\d)\s*\/\s*(?=[(+]?\d)/);
        let foundOnLine = false;
        parts.forEach(part => {
            const isFax = /^\s*(fax|f)\b/i.test(part);
            (part.match(PHONE_RE) || []).forEach(raw => {
                const number = raw.trim().replace(/^\((?!\+?\d+\))/, '');
                const digits = number.replace(/\D/g, '');
                if (digits.length < 7 || digits.length > 15) return;
                if (/^\d{4}[-\/.]\d{1,2}[-\/.]\d{1,2}$/.test(number)) return; // a date like 2025-11-09
                foundOnLine = true;
                if (isFax) return;
                if (!phones.some(p => p.replace(/\D/g, '') === digits)) phones.push(number);
            });
        });
        if (foundOnLine) used.add(i);
    });

    // Address lines are not names, roles or companies
    lines.forEach((l, i) => {
        if (!used.has(i) && (ADDRESS_RE.test(l.text) && /\d/.test(l.text) || /^\d{4,6}$/.test(l.text.trim()))) used.add(i);
    });

    const free = () => lines.map((l, i) => ({ ...l, i })).filter(l => !used.has(l.i));
    const heights = lines.map(l => l.height).sort((a, b) => a - b);
    const medianH = heights[Math.floor(heights.length / 2)] || 1;
    // Words of the email/website domain (example.com -> "example")
    const domainWords = [...emails.map(e => e.split('@')[1]), website.replace(/^https?:\/\//, '').replace(/^www\./, '')]
        .filter(Boolean)
        .map(d => d.split(/[./]/)[0].toLowerCase())
        .filter(d => d.length > 2);
    const mentionsDomain = text => {
        const t = text.toLowerCase().replace(/[^a-z0-9]/g, '');
        return domainWords.some(d => t.includes(d) || (t.length >= 4 && d.includes(t)));
    };

    // Role lines: any line with a job-title word, in any letter case
    const isRole = l => ROLE_RE.test(l.text) && !/[@\d]/.test(l.text) && l.text.split(/\s+/).length <= 7;

    // Name: a 2-4 word person name, usually near the top and among the larger text,
    // usually right above the job title, and often matching the email address. Logos are
    // usually one word, very large and low-confidence, so they don't fit this shape.
    const local = emails.flatMap(e => e.split('@')[0].toLowerCase().split(/[._-]+/)).filter(p => p.length > 1);
    const candidates = free().filter(l => nameShape(l.text) && !isRole(l) && !COMPANY_RE.test(l.text));
    const scoreName = l => {
        const lower = l.text.toLowerCase();
        const next = free().find(o => o.y0 > l.y0 && o.y0 - l.y1 < 3 * l.height && Math.abs(o.x0 - l.x0) < 4 * l.height);
        const words = l.text.replace(TITLE_RE, '').split(/\s+/).length;
        return Math.min(l.height / medianH, 2.5) * 2           // larger text
            + (next && isRole(next) ? 3 : 0)                     // a job title right below
            + (local.some(p => p.length > 2 && lower.includes(p)) ? 3 : 0) // matches the email
            + (words === 2 || words === 3 ? 1 : 0)
            + (l.conf - 70) / 30                                 // readable
            - (mentionsDomain(l.text) ? 3 : 0);                  // that's the company
    };
    let name = '';
    let nameLine = null;
    if (candidates.length) {
        nameLine = candidates.map(l => ({ l, s: scoreName(l) })).sort((a, b) => b.s - a.s)[0].l;
        used.add(nameLine.i);
        name = nameLine.text.replace(/^([A-Za-z]{2,4}),\s*/, '$1. ');
    }

    // Role: title lines right below the name (up to two, joined), otherwise any title line
    let role = '';
    const roleLines = [];
    if (nameLine) {
        let prev = nameLine;
        for (const l of free().filter(o => o.y0 > nameLine.y0).sort((a, b) => a.y0 - b.y0)) {
            if (roleLines.length === 2 || l.y0 - prev.y1 > 2.5 * Math.max(prev.height, l.height)) break;
            if (Math.abs(l.x0 - nameLine.x0) > 6 * nameLine.height) continue; // another column
            if (!isRole(l)) break;
            roleLines.push(l);
            prev = l;
        }
    }
    if (!roleLines.length) {
        const any = free().find(isRole);
        if (any) roleLines.push(any);
    }
    roleLines.forEach(l => used.add(l.i));
    role = roleLines.map(l => l.text.replace(/[,;]+$/, '')).join(', ');

    // Company: a line with a company suffix or organisation word. Prefer one that matches
    // the email/website domain, is not huge logo text, and is the most complete.
    const companyScore = l => (COMPANY_RE.test(l.text) ? 3 : 0)
        + (mentionsDomain(l.text) ? 2 : 0)
        + Math.min(l.text.split(/\s+/).length, 6) * 0.2
        + (l.conf - 70) / 30
        - (l.height > 1.8 * medianH ? 1.5 : 0);
    let company = '';
    const companyLines = free().filter(l => (COMPANY_RE.test(l.text) || mentionsDomain(l.text)) && !isRole(l) && !/@/.test(l.text));
    if (companyLines.length) {
        const best = companyLines.map(l => ({ l, s: companyScore(l) })).sort((a, b) => b.s - a.s)[0];
        if (best.s > 1) {
            company = best.l.text;
            used.add(best.l.i);
        }
    }
    // Fallback: the email or website domain (pharmatech.example -> Pharmatech)
    if (!company && domainWords.length) {
        const d = domainWords[0];
        company = d.charAt(0).toUpperCase() + d.slice(1);
    }

    return {
        name,
        company,
        role,
        phones,
        emails,
        phone: phones[0] || '', // first phone, kept for code that needs one value
        email: emails[0] || '', // first email
        linkedInUrl,
        website,
        // Cards rarely print a date; the meeting date is normally the day you scan the card
        meetingDate: findDate(allText) || localDate()
    };
}

export function parseCardLines(lines) {
    return parseCardText(lines);
}
