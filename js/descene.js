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
