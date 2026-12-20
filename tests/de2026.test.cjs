'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const sass = require('sass');
const fs = require('node:fs');

const css = sass.compile('scss/de2026.scss', {
    loadPaths: ['node_modules'],
    quietDeps: true,
    style: 'expanded'
}).css;

test('de2026 retains the existing stylesheet and both named palettes', () => {
    assert.match(css, /@font-face/);
    assert.match(css, /--dejade:\s*rgb\(/);
    assert.match(css, /\.bg-dejade\s*\{/);
    assert.match(css, /\.bg-dehalo\s*\{/);
    assert.match(css, /--brand-color:\s*var\(--dejade\)/);
    assert.match(css, /:root\[data-brand=denous\]\s*\{[^}]*--brand-color:\s*var\(--dehalo\)/);
    assert.match(css, /--brand-color-t:\s*var\(--dehalo-t\)/);
    assert.doesNotMatch(css, /--dejade:\s*var\(--dehalo\)/);
});

test('deHalo stays within its RGB bounds and has a matching 50% variant', () => {
    const [, r, g, b] = css.match(/--dehalo:\s*rgb\((\d+),\s*(\d+),\s*(\d+)\)/).map(Number);
    assert.ok(r >= 224 && r <= 255);
    assert.ok(g >= 160 && g <= 255);
    assert.ok(b >= 0 && b <= 31);
    assert.ok(css.includes(`--dehalo-t: rgba(${r}, ${g}, ${b}, 0.5)`));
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
    // Relative luminance is monotonic per sRGB channel, so this is the darkest gold.
    assert.ok(ratio([224,160,0], [34,34,34]) >= 4.5);
    assert.ok(ratio([224,160,0], [73,56,0]) >= 4.5);
});

test('committed outputs contain de2026 branding', () => {
    for (const file of ['demo/de2026.css', 'dist/de2026.min.css']) {
        const output = fs.readFileSync(file, 'utf8');
        assert.match(output, /--dehalo:/);
        assert.match(output, /data-brand=["']?denous/);
        assert.match(output, /--brand-color:\s*var\(--dehalo\)/);
    }
});
