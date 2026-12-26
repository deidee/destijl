'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('js/descene.js', 'utf8');

function eventTarget() {
    const listeners = new Map();
    return {
        addEventListener(name, fn) {
            if (!listeners.has(name)) listeners.set(name, new Set());
            listeners.get(name).add(fn);
        },
        removeEventListener(name, fn) { listeners.get(name)?.delete(fn); },
        dispatchEvent(event) { for (const fn of listeners.get(event.type) || []) fn(event); },
        fire(name, fields = {}) { this.dispatchEvent({ type: name, ...fields }); }
    };
}

function fixture() {
    const scene = { top: 300, height: 400, layers: [], getBoundingClientRect() { return { top: this.top, height: this.height }; } };
    scene.querySelectorAll = () => scene.layers;
    function layer(depth, angle = '0deg') {
        const attrs = new Map([['data-dediepte', String(depth)]]);
        const values = new Map();
        const element = {
            angle, values, attrs,
            getAttribute: name => attrs.get(name) ?? null,
            setAttribute: (name, value) => attrs.set(name, value),
            hasAttribute: name => attrs.has(name),
            removeAttribute: name => attrs.delete(name),
            closest: selector => { assert.equal(selector, '[data-descene]'); return scene; },
            style: { setProperty: (name, value) => values.set(name, value), removeProperty: name => values.delete(name) }
        };
        scene.layers.push(element);
        return element;
    }
    const a = layer(.35), b = layer(.8, '45deg'), c = layer(-.45);
    const mq = { ...eventTarget(), matches: false };
    const screen = { orientation: { ...eventTarget(), angle: 0 } };
    const window = {
        ...eventTarget(), matchMedia: () => mq, screen,
        isSecureContext: true, DeviceOrientationEvent: function () {}
    };
    const document = {
        ...eventTarget(), readyState: 'complete',
        documentElement: eventTarget(),
        querySelectorAll: selector => { assert.equal(selector, '[data-descene]'); return [scene]; }
    };
    let id = 0, time = 0;
    const queue = new Map(), timers = new Map();
    const context = {
        window, document, innerWidth: 1000, innerHeight: 1000,
        getComputedStyle: e => ({ getPropertyValue: () => e.angle }),
        requestAnimationFrame: fn => { queue.set(++id, fn); return id; },
        setTimeout: fn => { timers.set(++id, fn); return id; },
        clearTimeout: id => timers.delete(id),
        CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
        ResizeObserver: class { observe() {} disconnect() {} },
    };
    vm.runInNewContext(source, context);
    function settle() {
        let count = 0;
        while (queue.size) {
            if (++count > 300) throw new Error('Animation did not settle');
            const batch = [...queue.values()];
            queue.clear();
            time += 1000 / 60;
            for (const fn of batch) fn(time);
        }
        return count;
    }
    return { a, b, c, layer, scene, window, mq, screen, document, settle, timers, queue, engine: window.deDiepte };
}
const value = (element, key) => parseFloat(element.values.get('--dediepte-' + key));

test('pointer, signed parallax, screen-space shadow and finite inertia', () => {
    const f = fixture();
    f.settle();
    f.window.fire('pointermove', { clientX: 1000, clientY: 1000, pointerType: 'mouse' });
    const frames = f.settle();
    assert.ok(frames > 1);
    assert.equal(value(f.a, 'x'), 4.2);
    assert.equal(value(f.a, 'y'), 4.2);
    assert.equal(value(f.a, 'sx'), -.7);
    assert.equal(value(f.a, 'sy'), -.7);
    assert.equal(value(f.b, 'sx'), -2.263);
    assert.ok(Math.abs(value(f.b, 'sy')) < .001);
    assert.equal(value(f.c, 'x'), -5.4);
    assert.equal(value(f.c, 'material-depth'), .45);
    assert.equal(f.queue.size, 0);
});

test('scroll remains scene-relative; disabling motion restores static components', () => {
    const f = fixture();
    f.settle();
    f.scene.top = -400;
    f.window.fire('scroll');
    f.settle();
    assert.equal(value(f.a, 'y'), -11.2);
    f.engine.configure({ motion: false });
    f.settle();
    assert.equal(f.a.attrs.has('data-dediepte-active'), false);
    assert.equal(f.a.values.size, 0);
    f.engine.configure({ motion: true, dynamicLight: false });
    f.settle();
    assert.equal(value(f.a, 'sx'), .35);
    assert.equal(value(f.a, 'sy'), .7);
    f.mq.matches = true;
    f.mq.fire('change');
    f.settle();
    assert.equal(f.a.values.size, 0);
});

test('refresh handles invalid and removed layers without stale styles', () => {
    const f = fixture();
    f.settle();
    const bad = f.layer('no');
    const empty = f.layer('');
    f.scene.layers = f.scene.layers.filter(e => e !== f.a);
    f.engine.refresh();
    f.settle();
    assert.equal(f.a.values.size, 0);
    assert.equal(bad.values.size, 0);
    assert.equal(empty.values.size, 0);
    assert.equal(f.b.attrs.has('data-dediepte-active'), true);
});

test('device orientation permission, calibration, fallback and source switching', async () => {
    const f = fixture();
    f.settle();
    f.window.DeviceOrientationEvent.requestPermission = async () => 'denied';
    assert.equal(await f.engine.enableTilt(), 'denied');
    f.window.DeviceOrientationEvent.requestPermission = async () => 'granted';
    assert.equal(await f.engine.enableTilt(), 'waiting');
    f.window.fire('deviceorientation', { beta: 0, gamma: 0 });
    f.settle();
    assert.equal(f.engine.getState().sensorStatus, 'active');
    assert.equal(f.engine.getState().source, 'tilt');
    assert.equal(value(f.a, 'x'), 0);
    f.window.fire('deviceorientation', { beta: 0, gamma: 25 });
    f.settle();
    assert.equal(value(f.a, 'x'), 4.2);
    f.engine.calibrate();
    f.window.fire('deviceorientation', { beta: 0, gamma: 25 });
    f.settle();
    assert.equal(value(f.a, 'x'), 0);
    f.screen.orientation.angle = 90;
    f.screen.orientation.fire('change');
    f.window.fire('deviceorientation', { beta: 0, gamma: 25 });
    f.settle();
    assert.equal(value(f.a, 'x'), 0);
    f.window.fire('deviceorientation', { beta: 0, gamma: 0 });
    f.settle();
    assert.equal(value(f.a, 'y'), 4.2);
    f.engine.disableTilt();
    f.settle();
    assert.equal(f.engine.getState().source, 'pointer');
    assert.equal(f.engine.getState().sensorStatus, 'off');
    assert.equal(await f.engine.enableTilt(), 'waiting');
    for (const timer of f.timers.values()) timer();
    f.settle();
    assert.equal(f.engine.getState().sensorStatus, 'no-readings');
});

test('reduced motion blocks sensor permission and clamps settings', async () => {
    const f = fixture();
    f.mq.matches = true;
    let prompts = 0;
    f.window.DeviceOrientationEvent.requestPermission = async () => { prompts++; return 'granted'; };
    assert.equal(await f.engine.enableTilt(), 'disabled');
    assert.equal(prompts, 0);
    assert.equal(f.engine.configure({ pointer: 999, scroll: -1 }).pointer, 60);
    assert.equal(f.engine.getState().scroll, 0);
    assert.equal(f.engine.reset().scroll, 32);
});

test('nested deScene uses only its closest scroll reference', () => {
    const f = fixture();
    f.settle();
    const nested = {
        querySelectorAll: () => [f.b],
        getBoundingClientRect: () => ({ top: -400, height: 400 })
    };
    f.b.closest = selector => {
        assert.equal(selector, '[data-descene]');
        return nested;
    };
    f.document.querySelectorAll = selector => {
        assert.equal(selector, '[data-descene]');
        return [f.scene, nested];
    };
    let writes = 0;
    const set = f.b.style.setProperty;
    f.b.style.setProperty = (name, value) => { writes++; set(name, value); };
    f.engine.refresh();
    f.settle();
    assert.equal(value(f.a, 'y'), 0);
    assert.equal(value(f.b, 'y'), -25.6);
    assert.equal(writes, 5);
});
