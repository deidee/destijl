'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const sass = require('sass');
const fs = require('node:fs');

const options = {
    loadPaths: ['node_modules'],
    quietDeps: true,
    style: 'expanded'
};
const css = sass.compile('scss/de2026.scss', options).css;
const legacy = sass.compile('scss/de2023.scss', options).css;

test('de2026 shares de2023 components while retaining both literal palettes', () => {
    assert.match(css, /@font-face/);
    assert.match(css, /--dejade:\s*rgb\(/);
    assert.match(css, /\.bg-dejade\s*\{/);
    assert.match(css, /\.bg--dejade\s*\{[^}]*background-color:\s*var\(--dejade\)/);
    assert.match(css, /\.bg-dehalo\s*\{/);
    assert.match(css, /--brand-color:\s*var\(--dejade\)/);
    assert.match(css, /:root\[data-brand=denous\]\s*\{[^}]*--brand-color:\s*var\(--dehalo\)/);
    assert.match(css, /--brand-color-t:\s*var\(--dehalo-t\)/);
    assert.doesNotMatch(css, /--dejade:\s*var\(--dehalo\)/);
    assert.match(legacy, /@font-face/);
    assert.match(legacy, /--dejade:/);
    assert.doesNotMatch(legacy, /--brand-(?:sample|color)|--dehalo:|data-brand=denous/);
});

function rgb(color) {
    return color.match(/[\d.]+/g).map(Number);
}

function isHalo([r, g, b]) {
    return r >= 224 && r <= 255 && g >= 160 && g <= 255 && b >= 0 && b <= 31;
}

function isJade([r, g, b]) {
    return r >= 0 && r <= 127 && g >= 127 && g <= 255 && b >= 0 && b <= 191;
}

test('deHalo stays within its RGB bounds and has a matching 50% variant', () => {
    const [r, g, b] = rgb(css.match(/--dehalo:\s*(rgb\([^)]*\))/)[1]);
    assert.ok(isHalo([r, g, b]));
    assert.ok(css.includes(`--dehalo-t: rgba(${r}, ${g}, ${b}, 0.5)`));
});

test('each generated brand sample retains a separate jade fallback and matching halo opacity', () => {
    const samples = new Map([...css.matchAll(/--brand-sample-(\d+):\s*(rgba?\([^)]*\))/g)]
        .map(([, index, color]) => [index, color]));
    const references = [...css.matchAll(/var\(--brand-sample-(\d+),\s*(rgba?\([^)]*\))\)/g)];
    assert.ok(samples.size >= 32, 'glass and other variations must stay independent');
    assert.equal(new Set(references.map(([, index]) => index)).size, samples.size);
    for (const [, index, fallback] of references) {
        assert.ok(samples.has(index), `missing halo sample ${index}`);
        const jade = rgb(fallback), halo = rgb(samples.get(index));
        assert.ok(isJade(jade), fallback);
        assert.ok(isHalo(halo), samples.get(index));
        assert.equal(jade[3] ?? 1, halo[3] ?? 1);
    }
    assert.ok(new Set(samples.values()).size > 1);
});

test('brand-aware styling reaches glass, forms, network icons, gradients and design illustrations', () => {
    assert.match(css, /--hetglas-color:\s*var\(--brand-sample-/);
    assert.match(css, /\[data-hetglas-jade="1"\][^\{]*\{[^}]*--hetglas-color:\s*var\(--brand-sample-/);
    assert.match(css, /--input-accent:\s*var\(--brand-sample-/);
    assert.match(css, /\.icon-network rect:nth-of-type\(1\)\s*\{[^}]*fill:\s*var\(--brand-sample-/);
    assert.match(css, /--deiris:\s*conic-gradient\(var\(--brand-sample-/);
    assert.match(css, /html\.begrippen \.index[^\{]*\{[^}]*background-color:\s*var\(--brand-sample-/);
    assert.match(css, /html\.ontwerp\[data-ontwerp=identiteiten\] svg\.triangle\s*\{[^}]*fill:\s*var\(--brand-sample-/);
    assert.match(css, /--brand-color-demuis:\s*var\(--dehalo-demuis,\s*var\(--dehalo\)\)/);
    assert.match(css, /background-color:\s*var\(--brand-color-t,\s*var\(--dejade-deselectie\)\)/);
});

test('regular links follow the active brand; destination links retain their specific hover colors', () => {
    assert.match(css, /a\s*\{[^}]*color:\s*var\(--brand-color-text,\s*var\(--dejade\)\)/);
    assert.match(css, /a:hover\s*\{[^}]*color:\s*var\(--brand-color-link-hover,/);
    assert.match(css, /--brand-color-link-hover:\s*var\(--brand-color-text\)/);
    assert.match(css, /\[href="https:\/\/denous\.nl" i\][^{}]*:hover\s*\{\s*color:\s*var\(--dehalo\)\s*!important/);
    assert.match(css, /\[href="https:\/\/www\.denous\.nl" i\]/);
    assert.match(css, /a\[href\*="\/\/facebook\.com"\]:hover[^{}]*\{[^}]*color:[^;}]*!important/);
    assert.doesNotMatch(legacy, /denous\.nl/);
});

test('deNous respects device and explicit light/dark modes', () => {
    assert.match(css, /:root\[data-brand=denous\]\[data-mode~=dark\]\s*\{[^}]*--brand-color-text:\s*var\(--brand-color\)/);
    assert.match(css, /:root\[data-brand=denous\]\[data-mode~=light\]\s*\{[^}]*--brand-color-text:\s*var\(--brand-color-ink\)/);
    assert.match(css, /:where\(:root\[data-brand=denous\]\) ::selection/);
});

function luminance(rgb) {
    return rgb.map(c => c/255).map(c => c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4)
        .reduce((acc, c, i) => acc + c*[.2126,.7152,.0722][i], 0);
}
function ratio(a,b) { const x=luminance(a),y=luminance(b); return (Math.max(x,y)+.05)/(Math.min(x,y)+.05); }
test('gold and dark ink have sufficient text contrast on their intended surfaces', () => {
    assert.ok(ratio([73,56,0], [250,250,250]) >= 4.5);
    assert.ok(ratio([73,56,0], [255,255,255]) >= 4.5);
    assert.ok(ratio([224,160,0], [34,34,34]) >= 4.5);
    assert.ok(ratio([224,160,0], [73,56,0]) >= 4.5);
});

test('committed outputs and default demo layout use de2026', () => {
    for (const file of ['demo/css/de2026.css', 'dist/css/de2026.min.css']) {
        const output = fs.readFileSync(file, 'utf8');
        assert.match(output, /--dehalo:/);
        assert.match(output, /data-brand=["']?denous/);
        assert.match(output, /--brand-color:\s*var\(--dehalo\)/);
        assert.match(output, /--brand-sample-32:/);
        assert.match(output, /denous\.nl/);
    }
    assert.match(fs.readFileSync('templates/layout/default.html.twig', 'utf8'), /href="css\/de2026\.css"/);
});
