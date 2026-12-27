/*
 * deScene — scene infrastructure; deDiepte from the Diepte II experiment.
 * No dependencies; load with defer, only on pages that use scenes.
 */
(function () {
    'use strict';

    if (window.deDiepte) return;

    const defaults = Object.freeze({
        pointer: 12, scroll: 32, tilt: 12, inertia: 65,
        shadow: 2, dynamicLight: true, motion: true
    });
    const settings = { ...defaults };
    const clamp = (v, min = -1, max = 1) => Math.max(min, Math.min(max, v));
    const mq = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
    const enabled = () => settings.motion && !mq.matches;
    const sceneSelector = '[data-descene]';
    const layerSelector = '[data-dediepte]';
    const variables = ['--dediepte-x', '--dediepte-y', '--dediepte-sx', '--dediepte-sy', '--dediepte-material-depth'];

    let scenes = [], frame = 0, lastTime = null, geometryDirty = true;
    let tx = 0, ty = 0, x = 0, y = 0;
    let source = 'pointer', sensorOn = false, neutral = null, readings = 0, timer = 0;
    let sensorStatus = 'off', permissionPending = false, generation = 0;
    let observer;

    function announce(status) {
        sensorStatus = status;
        document.dispatchEvent(new CustomEvent('dediepte:sensor', { detail: { status } }));
        return status;
    }

    function resetVector() {
        tx = ty = 0;
        schedule();
    }

    function clean(element) {
        element.removeAttribute('data-dediepte-active');
        for (const name of variables) element.style.removeProperty(name);
    }

    // deRuit rotates the glass and lead in their pseudo-elements. Undo this
    // angle for the shadow so the light remains in screen coordinates.
    function rotation(element) {
        const value = getComputedStyle(element).getPropertyValue('--deruit-rotation').trim();
        const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(deg|rad|grad|turn)$/.exec(value);
        if (!match) return 0;
        const n = Number(match[1]);
        return n * { deg: Math.PI / 180, rad: 1, grad: Math.PI / 200, turn: 2 * Math.PI }[match[2]];
    }

    function refresh() {
        const previous = new Set(scenes.flatMap(scene => scene.layers.map(layer => layer.element)));
        scenes = Array.from(document.querySelectorAll(sceneSelector), element => ({
            element, scroll: 0,
            layers: Array.from(element.querySelectorAll(layerSelector))
                .filter(layer => layer.closest(sceneSelector) === element && layer.getAttribute('data-dediepte').trim() !== '')
                .map(element => ({ element, depth: Number(element.getAttribute('data-dediepte')), angle: 0 }))
                .filter(layer => Number.isFinite(layer.depth))
        })).filter(scene => scene.layers.length);

        for (const scene of scenes) {
            for (const layer of scene.layers) previous.delete(layer.element);
        }
        for (const element of previous) clean(element);

        if (observer) {
            observer.disconnect();
            for (const scene of scenes) observer.observe(scene.element);
        }
        geometryDirty = true;
        schedule();
    }

    function schedule() {
        if (!frame && scenes.length) frame = requestAnimationFrame(render);
    }

    function invalidate() {
        geometryDirty = true;
        schedule();
    }

    function render(time) {
        frame = 0;
        if (!enabled()) {
            x = y = 0;
            lastTime = null;
            for (const scene of scenes) for (const layer of scene.layers) clean(layer.element);
            return;
        }

        // All measurements precede writes; pointer-only changes need no
        // geometry reads. Scroll is relative to the centre of each scene.
        if (geometryDirty) {
            for (const scene of scenes) {
                const r = scene.element.getBoundingClientRect();
                scene.scroll = clamp((r.top + r.height / 2 - innerHeight / 2) / Math.max(1, (innerHeight + r.height) / 2));
                for (const layer of scene.layers) layer.angle = rotation(layer.element);
            }
            geometryDirty = false;
        }

        // Same inertia as the experiment at 60 Hz, adjusted for refresh rate.
        const dt = lastTime === null ? 16.667 : clamp(time - lastTime, 0, 100);
        const ease = 1 - Math.pow(settings.inertia / 100, dt / 16.667);
        x += (tx - x) * ease;
        y += (ty - y) * ease;
        if (Math.abs(tx - x) < .001) x = tx;
        if (Math.abs(ty - y) < .001) y = ty;

        const p = source === 'tilt' ? settings.tilt : settings.pointer;
        for (const scene of scenes) {
            for (const { element, depth, angle } of scene.layers) {
                // Signed depth for parallax; material distance is nonnegative.
                const d = Math.abs(depth);
                const sx = (settings.dynamicLight ? -x : .5) * settings.shadow * d;
                const sy = (settings.dynamicLight ? -y : 1) * settings.shadow * d;
                const cos = Math.cos(angle), sin = Math.sin(angle);
                element.style.setProperty('--dediepte-x', (x * p * depth).toFixed(3) + 'px');
                element.style.setProperty('--dediepte-y', ((y * p + scene.scroll * settings.scroll) * depth).toFixed(3) + 'px');
                element.style.setProperty('--dediepte-sx', (sx * cos + sy * sin).toFixed(3) + 'px');
                element.style.setProperty('--dediepte-sy', (-sx * sin + sy * cos).toFixed(3) + 'px');
                element.style.setProperty('--dediepte-material-depth', String(d));
                if (!element.hasAttribute('data-dediepte-active')) element.setAttribute('data-dediepte-active', '');
            }
        }

        if (x !== tx || y !== ty) {
            lastTime = time;
            schedule();
        } else {
            lastTime = null;
        }
    }

    function configure(options = {}) {
        for (const [key, max] of Object.entries({ pointer: 60, scroll: 120, tilt: 60, inertia: 95, shadow: 12 })) {
            if (typeof options[key] === 'number' && Number.isFinite(options[key])) settings[key] = clamp(options[key], 0, max);
        }
        for (const key of ['motion', 'dynamicLight']) {
            if (typeof options[key] === 'boolean') settings[key] = options[key];
        }
        if (!enabled()) {
            if (sensorOn || permissionPending) disableTilt();
            tx = ty = 0;
        }
        schedule();
        return { ...settings };
    }

    function orientation(event) {
        if (!sensorOn || !enabled() || !Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
        const angle = (window.screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
        const beta = event.beta * Math.PI / 180, gamma = event.gamma * Math.PI / 180;
        const gx = Math.cos(beta) * Math.sin(gamma), gy = Math.sin(beta);
        const v = [gx * Math.cos(angle) + gy * Math.sin(angle), -gx * Math.sin(angle) + gy * Math.cos(angle)];
        if (!neutral) neutral = v;
        const dead = n => Math.abs(n) < .025 ? 0 : clamp((n - Math.sign(n) * .025) / .317);
        tx = dead(v[0] - neutral[0]);
        ty = dead(v[1] - neutral[1]);
        source = 'tilt';
        if (!readings) {
            clearTimeout(timer);
            announce('active');
        }
        readings++;
        schedule();
    }

    function disableTilt(status = 'off') {
        generation++;
        permissionPending = false;
        sensorOn = false;
        window.removeEventListener('deviceorientation', orientation);
        clearTimeout(timer);
        neutral = null;
        readings = 0;
        source = 'pointer';
        resetVector();
        return announce(status);
    }

    // Call directly from a user gesture, never on page load.
    async function enableTilt() {
        if (!enabled() || !scenes.length) return announce('disabled');
        if (sensorOn || permissionPending) return sensorStatus;
        if (!window.isSecureContext || !window.DeviceOrientationEvent) return announce('unavailable');
        const request = ++generation;
        permissionPending = true;
        announce('requesting');
        try {
            const api = window.DeviceOrientationEvent;
            if (typeof api.requestPermission === 'function') {
                const permission = await api.requestPermission();
                if (request !== generation) return sensorStatus;
                if (permission !== 'granted') return disableTilt('denied');
            }
            if (request !== generation || !enabled()) return sensorStatus;
            permissionPending = false;
            sensorOn = true;
            neutral = null;
            readings = 0;
            resetVector();
            window.addEventListener('deviceorientation', orientation);
            timer = setTimeout(() => { if (!readings) disableTilt('no-readings'); }, 3500);
            return announce('waiting');
        } catch (error) {
            if (request !== generation) return sensorStatus;
            return disableTilt('error');
        }
    }

    function calibrate() {
        neutral = null;
        resetVector();
    }

    function preferenceChanged() {
        if (!enabled()) {
            if (sensorOn || permissionPending) disableTilt();
            tx = ty = 0;
        }
        invalidate();
    }

    function init() {
        if (typeof ResizeObserver === 'function') observer = new ResizeObserver(invalidate);
        refresh();
        window.addEventListener('pointermove', event => {
            if (!enabled() || !scenes.length || event.pointerType === 'touch' || sensorOn) return;
            source = 'pointer';
            tx = clamp(event.clientX / Math.max(1, innerWidth) * 2 - 1);
            ty = clamp(event.clientY / Math.max(1, innerHeight) * 2 - 1);
            schedule();
        }, { passive: true });
        document.documentElement.addEventListener('pointerleave', () => { if (!sensorOn) resetVector(); });
        window.addEventListener('blur', resetVector);
        window.addEventListener('scroll', invalidate, { passive: true, capture: true });
        window.addEventListener('resize', invalidate, { passive: true });
        window.screen.orientation?.addEventListener('change', calibrate);
        window.addEventListener('orientationchange', calibrate);
        if (mq.addEventListener) mq.addEventListener('change', preferenceChanged);
        else mq.addListener(preferenceChanged);
    }

    window.deDiepte = Object.freeze({
        configure, refresh, enableTilt, disableTilt, calibrate,
        reset() { calibrate(); return configure(defaults); },
        getState() { return { ...settings, source, sensorStatus, sensorOn, supported: enabled() }; }
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
}());

/*
 * deLens — analogue optical overlay for deScene.
 * Independent of deDiepte; remove this entire IIFE to remove the component.
 *
 * Opt in on <html> or <body> (body wins):
 *   data-delens             default strength (CSS: .88)
 *   data-delens="0.65"      strength, between 0 and 1
 *   data-delens="off"       disabled
 *   data-delens-defocus     optional live peripheral blur (off by default)
 *
 * Requires components/_descene.scss. No images, animation, or scroll handler.
 */
(function () {
    'use strict';

    if (window.deLens) return;

    let overlay = null, draw = null, preferences = null, resizeTimer = 0;

    function createRenderer(canvas) {
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        // Low-resolution continuous-tone field; no per-pixel grain or noise.
        const field = document.createElement('canvas'), fc = field.getContext('2d');
        if (!fc) return null;
        const clamp = x => Math.max(0, Math.min(1, x));
        const smooth = (a, b, x) => {
            const t = clamp((x - a) / (b - a));
            return t * t * (3 - 2 * t);
        };
        const bell = (x, center, width) => Math.exp(-(((x - center) / width) ** 2));
        function rng(seed) {
            return () => {
                seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
                return seed / 4294967296;
            };
        }
        function draw() {
            // Limit both canvas sizes to keep memory and initial drawing cost low.
            const vw = canvas.clientWidth, vh = canvas.clientHeight;
            if (!vw || !vh) return;
            const scale = Math.min(1, 1500 / Math.max(vw, vh));
            const w = canvas.width = Math.max(1, Math.round(vw * scale));
            const h = canvas.height = Math.max(1, Math.round(vh * scale));
            const k = Math.min(w, h);
            const fscale = Math.min(1, 384 / Math.max(w, h));
            const fw = field.width = Math.max(1, Math.round(w * fscale));
            const fh = field.height = Math.max(1, Math.round(h * fscale));
            const im = fc.createImageData(fw, fh);

            // Transparent compositing, in premultiplied-alpha form.
            let rr, gg, bb, aa;
            function over(r, g, b, a) {
                a = clamp(a);
                rr = rr * (1 - a) + r * a;
                gg = gg * (1 - a) + g * a;
                bb = bb * (1 - a) + b * a;
                aa = aa * (1 - a) + a;
            }
            for (let y = 0; y < fh; y++) {
                const v = (y + .5) / fh;
                const wav = Math.sin(v * 16.7 + .7) * .007 + Math.sin(v * 39 + 2.4) * .0025;
                for (let x = 0; x < fw; x++) {
                    const u = (x + .5) / fw;
                    const ix = (x + y * fw) * 4;
                    rr = gg = bb = aa = 0;

                    // Distorted gate: slight asymmetry and organic, wavy edges.
                    const hor = Math.sin(u * 18 + 1.8) * .009 + Math.sin(u * 51) * .002;
                    const left = u + wav;
                    const right = 1 - u - wav * .75;
                    const top = v + hor * .5;
                    const bottom = 1 - v - hor;
                    const edge = Math.min(left, right, top, bottom);
                    const radial = Math.hypot((u - .48) / .70, (v - .45) / .66);
                    const shade = smooth(.40, 1.05, radial);
                    const stain = .5 + .24 * Math.sin(u * 16 + v * 13) +
                        .17 * Math.sin(u * 37 - v * 19) + .09 * Math.cos(v * 51 + u * 31);

                    // A little amber transmission; much stronger lens falloff at corners.
                    over(144, 99, 56, .035 + shade * .07);
                    over(43, 26, 34, shade * .49);
                    over(49, 29, 21, (1 - smooth(.006, .106, edge)) * (.16 + .14 * stain));

                    // Broad fog and asymmetrical light leaks like poorly sealed film.
                    const leakR = bell(right, -.018, .155) * bell(v, .30, .42);
                    const leakL = bell(left, -.025, .14) * bell(v, .84, .32);
                    const leakB = bell(bottom, -.01, .115) * bell(u, .21, .29);
                    over(143, 45, 59, leakR * .32);
                    over(232, 71, 19, leakR * (.22 + .18 * stain));
                    over(250, 146, 41, leakL * .46);
                    over(252, 208, 122, leakB * .30);

                    // A glowing ribbon just inside the right edge, varying in width.
                    const rline = .016 + .021 * Math.sin(v * 9 + .2) + .010 * Math.cos(v * 23);
                    over(255, 171, 82, bell(right, rline, .011 + .008 * stain) *
                        bell(v, .34, .27) * .67);
                    over(254, 220, 159, bell(right, rline + .006, .0045) *
                        bell(v, .22, .21) * .45);
                    over(197, 50, 35, bell(right, rline + .047, .026) *
                        bell(v, .44, .36) * .22);

                    // Subtle cool anti-halation colour along opposite edges. This is
                    // a colour veil, not a displacement of the underlying pixels.
                    over(60, 137, 147, bell(top, .045 + hor, .046) * bell(u, .19, .40) * .27);
                    over(72, 81, 148, bell(left, .032, .027) * bell(v, .23, .36) * .23);
                    over(160, 94, 145, bell(bottom, .025 + hor, .045) * bell(u, .77, .31) * .22);

                    // Slanted flare leaking across the image, faint away from its source.
                    const flare = bell(v, .97 - .34 * u + .027 * Math.sin(u * 6), .048 + u * .04);
                    over(255, 212, 135, flare * bell(u, -.08, .43) * .15);
                    over(255, 237, 193, bell(u, .13, .27) * bell(v, .045, .18) * .09);

                    // The narrow dark outer gate with gently mottled emulsion.
                    const gate = 1 - smooth(-.006, .016 + stain * .004, edge);
                    over(25, 16, 20, gate * (.70 + stain * .16));
                    const damaged = bell(edge, .022, .010) * (1 - smooth(.35, .76, stain));
                    over(73, 42, 33, damaged * .21);

                    if (aa > 0) {
                        im.data[ix] = rr / aa; im.data[ix + 1] = gg / aa;
                        im.data[ix + 2] = bb / aa; im.data[ix + 3] = aa * 255;
                    }
                }
            }
            fc.putImageData(im, 0, 0);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(field, 0, 0, w, h);

            // Soft internal reflections, clipped by the frame, not perfect rings.
            function ghost(x, y, rx, ry, angle, rgb, a) {
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(angle);
                ctx.scale(rx, ry);
                const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
                const color = alpha => 'rgba(' + rgb + ',' + alpha + ')';
                g.addColorStop(0, color(a * .13));
                g.addColorStop(.63, color(a * .04));
                g.addColorStop(.78, color(a));
                g.addColorStop(.91, color(a * .24));
                g.addColorStop(1, color(0));
                ctx.fillStyle = g;
                ctx.fillRect(-1, -1, 2, 2);
                ctx.restore();
            }
            ghost(w * .98, h * .12, k * .49, k * .24, -.82, '255,202,160', .14);
            ghost(w * .78, h * .27, k * .12, k * .08, -.68, '203,146,153', .076);
            ghost(w * .12, h * .89, k * .28, k * .13, -.36, '255,228,168', .13);

            // Sparse film damage: mostly close to the edges, with no grain tile.
            const r = rng(719745);
            for (let i = 0; i < 38; i++) {
                const side = i % 4;
                const t = r(), d = r() ** 2 * .16;
                const x = (side === 0 ? d : side === 1 ? 1 - d : t) * w;
                const y = (side === 2 ? d : side === 3 ? 1 - d : t) * h;
                const radius = (.45 + r() ** 3 * 2.3) * Math.max(.65, k / 900);
                ctx.fillStyle = i % 3 === 0 ? 'rgba(255,224,184,.40)' : 'rgba(42,24,21,.35)';
                ctx.beginPath();
                ctx.ellipse(x, y, radius, radius * (.45 + r() * .75), r() * Math.PI, 0, Math.PI * 2);
                ctx.fill();
            }

            // Broken vertical film scratches near the gate rather than across type.
            for (const [u, start, end, tint] of [
                [.026, .08, .46, 'rgba(245,210,177,.29)'],
                [.039, .58, .92, 'rgba(53,26,21,.28)'],
                [.95, .15, .81, 'rgba(255,204,154,.25)'],
                [.974, .05, .53, 'rgba(52,23,26,.36)']
            ]) {
                ctx.strokeStyle = tint;
                ctx.lineWidth = Math.max(.55, k * .0012);
                for (let s = start; s < end;) {
                    const e = Math.min(end, s + .035 + r() * .13);
                    const x = u * w, wobble = (r() - .5) * 2.5;
                    ctx.beginPath();
                    ctx.moveTo(x, s * h);
                    ctx.quadraticCurveTo(x + wobble, (s + e) * .5 * h, x + wobble * .8, e * h);
                    ctx.stroke();
                    s = e + .009 + r() * .05;
                }
            }
            // A few curled dust fibres trapped against the film gate.
            for (const [u, v, angle] of [[.073, .16, .6], [.911, .86, -1.2], [.19, .965, .2]]) {
                ctx.save();
                ctx.translate(u * w, v * h);
                ctx.rotate(angle);
                const len = k * .052;
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.bezierCurveTo(-len * .2, -len * .25, len * .54, -len * .65, len * .13, -len);
                ctx.strokeStyle = 'rgba(47,27,25,.37)';
                ctx.lineWidth = Math.max(.6, k * .001);
                ctx.stroke();
                ctx.restore();
            }
        }

        return draw;
    }

    function onResize() {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            resizeTimer = 0;
            if (draw && !preferences?.matches) draw();
        }, 140);
    }

    function onPreferenceChange() {
        // The stylesheet hides the layer in these modes. Draw again if
        // the preference is turned off, including after a hidden resize.
        if (draw && !preferences?.matches) draw();
    }

    function destroy() {
        document.removeEventListener('DOMContentLoaded', refresh);
        clearTimeout(resizeTimer);
        resizeTimer = 0;
        window.removeEventListener('resize', onResize);
        if (preferences?.removeEventListener) preferences.removeEventListener('change', onPreferenceChange);
        else if (preferences?.removeListener) preferences.removeListener(onPreferenceChange);
        preferences = null;
        if (overlay) overlay.remove();
        overlay = draw = null;
    }

    function refresh() {
        destroy();

        if (!document.body) {
            document.addEventListener('DOMContentLoaded', refresh, { once: true });
            return false;
        }

        // Opt in once for the viewport, never for individual scene layers.
        const owner = document.body.hasAttribute('data-delens') ? document.body : document.documentElement;
        if (!owner.hasAttribute('data-delens')) return false;

        const value = owner.getAttribute('data-delens').trim().toLowerCase();
        const useDefault = ['', 'on', 'true'].includes(value);
        const strength = Number(value);
        if (!useDefault && (!Number.isFinite(strength) || strength <= 0)) return false;

        overlay = document.createElement('div');
        overlay.hidden = true;
        overlay.setAttribute('data-delens-overlay', '');
        overlay.setAttribute('aria-hidden', 'true');
        overlay.setAttribute('inert', '');
        if (!useDefault) overlay.style.setProperty('--delens-strength', String(Math.min(1, strength)));
        if (owner.hasAttribute('data-delens-defocus')) overlay.setAttribute('data-delens-soft', '');

        const softness = document.createElement('div');
        softness.setAttribute('data-delens-softness', '');
        const canvas = document.createElement('canvas');
        overlay.append(softness, canvas);
        document.body.append(overlay);

        // If the SCSS has not been loaded, never leave an unstyled canvas
        // on the page. refresh() can be called again after the CSS loads.
        if (getComputedStyle(overlay).getPropertyValue('--delens-styles').trim() !== '1') {
            destroy();
            return false;
        }

        draw = createRenderer(canvas);
        if (!draw) {
            destroy();
            return false;
        }

        overlay.hidden = false;
        preferences = window.matchMedia('(forced-colors: active), (prefers-reduced-transparency: reduce)');
        if (!preferences.matches) draw();
        if (preferences.addEventListener) preferences.addEventListener('change', onPreferenceChange);
        else if (preferences.addListener) preferences.addListener(onPreferenceChange);
        window.addEventListener('resize', onResize, { passive: true });

        return true;
    }

    // The only public API; no connection to window.deDiepte or its settings.
    window.deLens = Object.freeze({ refresh, destroy });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh, { once: true });
    else refresh();
}());
