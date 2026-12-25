// Runs the live sky: where the camera is, what is being lit, and when to redraw.
//
// The stars behind are painted once onto a spare canvas and reused until the camera moves, so a
// sky that is only shimmering costs almost nothing. While the camera moves every frame is new, so
// they go straight onto the screen, and a slow device leaves out the faintest until it stops.

import { paintClouds } from "./clouds";
import { CONSTELLATIONS, constellation } from "./constellations";
import { loadField } from "./field";
import { between, facing, facingPoint, overheadRA, RAD, turnBetween } from "./geometry";
import { createView, paintBackdrop, paintConstellation, paintGlints, paintGrain, paintMeteor, paintNames, paintOutline, project } from "./paint";
import { backgroundFor, paletteFor, sunFor } from "./palette";

const LINE_MS = 420;
const FLARE_MS = 950;
const RETRACE_MS = 2600;
const METEOR_MS = 1100;
const SHIMMER_FRAME_MS = 70;
const MOVING_MS = 250; // two new pictures within this time mean the camera is moving, even on a slow device
const LATE_MS = 45; // if the frame after painting a still sky keeps being this late, the clouds stop drifting
const EASY_MS = 7; // more work than this per frame, and the faintest stars are left out while it moves
const ZOOM = { closest: 15, widest: 130 }; // degrees of sky

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const NOTHING = { stars: [], specks: new Float32Array() };

export class SkyEngine {
    constructor(canvas) {
        this.canvas = canvas;
        this.context = canvas.getContext("2d", { alpha: false });
        this.spare = document.createElement("canvas");
        this.spareContext = this.spare.getContext("2d", { alpha: false });
        this.field = NOTHING;

        this.theme = "night";
        this.still = false; // set when the person asked their device for less motion
        this.scene = { focus: null, lit: {}, names: false };
        this.frame = null;
        this.camera = { orientation: facing(overheadRA(), 20), fov: 80 };
        this.flight = null;
        this.effects = [];
        this.lean = { x: 0, y: 0, toX: 0, toY: 0 };
        this.glide = null;

        this.windows = 0;
        this.stale = true; // the camera or the scene changed since the last frame
        this.spareIsOld = false; // the last frames went straight onto the screen
        this.dirty = true; // something small changed, so the screen needs painting
        this.movedAt = 0;
        this.load = 0; // roughly how hard a moving frame is for this device, in ms
        this.drift = 0; // how long the clouds have been drifting, in ms
        this.cloudsRest = false; // set on devices that can't keep up with drifting clouds
        this.wait = 0; // roughly how long after painting a still sky the next frame comes, in ms
        this.paintedStill = false; // the last tick did that
        this.lastTick = 0;
        this.sides = new Map(); // which side of its figure each name is on
        this.names = []; // and where on screen that is
        this.lastPaint = 0;
        this.request = null;
        this.tick = this.tick.bind(this);

        loadField().then((field) => {
            this.field = field;
            this.stale = true;
            this.wake();
        });
    }

    // ── Being on screen ──────────────────────────────────────────────────

    /** Called by each window onto the sky as it appears and disappears. With none open, nothing runs. */
    open() {
        this.windows++;
        this.wake();
        return () => {
            this.windows--;
        };
    }

    destroy() {
        cancelAnimationFrame(this.request);
        this.request = null;
        this.windows = 0;
    }

    resize() {
        const width = this.canvas.clientWidth;
        const height = this.canvas.clientHeight;
        const density = Math.min(window.devicePixelRatio || 1, 2);
        if (!width || !height) return;
        if (this.size?.width === width && this.size.height === height && this.size.density === density) return;
        this.size = { width, height, density };
        for (const canvas of [this.canvas, this.spare]) {
            canvas.width = Math.round(width * density);
            canvas.height = Math.round(height * density);
        }
        this.stale = true;
        this.wake();
    }

    setTheme(theme) {
        this.theme = theme;
        this.stale = true;
        this.wake();
    }

    /** @param scene { focus: name of the constellation to show in full, lit: { name: stars }, names: show all names } */
    setScene(scene) {
        this.scene = scene;
        this.stale = true;
        this.wake();
    }

    // ── Moving the camera ────────────────────────────────────────────────

    /**
     * Look at a constellation, or at a point given as { ra, dec, fov }.
     * @param frame  the part of the screen it should fill
     */
    lookAt(target, frame, { instantly = false } = {}) {
        const shape = target.name && constellation(target.name);
        const to = shape
            ? { orientation: facing(shape.ra, shape.dec), fov: Math.max(ZOOM.closest, shape.radius * 2 * (target.room ?? 1.3)) }
            : { orientation: facing(target.ra, target.dec), fov: target.fov };
        this.glide = null;

        if (instantly || this.still || !this.frame || !this.size) {
            Object.assign(this.camera, to);
            this.frame = frame;
            this.flight = null;
        } else {
            const turn = turnBetween(this.camera.orientation, to.orientation);
            this.flight = {
                from: { ...this.camera, frame: this.frame },
                to: { ...to, frame },
                start: performance.now(),
                duration: 650 + 950 * Math.min(1, turn / 80),
                // Pull back in the middle of a long flight, to see where it's going
                rise: Math.min(1.1, turn / 60),
            };
        }
        this.stale = true;
        this.wake();
    }

    /** The visible area changed shape without the camera going anywhere. */
    setFrame(frame) {
        if (this.flight) this.flight.to.frame = frame;
        else this.frame = frame;
        this.stale = true;
        this.wake();
    }

    fly(now) {
        const { from, to, start, duration, rise } = this.flight;
        const raw = Math.min(1, (now - start) / duration);
        const t = ease(raw);
        this.camera.orientation = between(from.orientation, to.orientation, t);
        this.camera.fov = clamp(Math.exp(mix(Math.log(from.fov), Math.log(to.fov), t)) * (1 + rise * Math.sin(Math.PI * t)), 1, 140);
        this.frame = Object.fromEntries(["x", "y", "width", "height"].map((side) => [side, mix(from.frame[side], to.frame[side], t)]));
        if (raw === 1) this.flight = null;
        this.stale = true;
    }

    /** Lean a little towards the pointer. Both from -1 to 1. */
    leanTowards(x, y) {
        if (this.still) return;
        this.lean.toX = x;
        this.lean.toY = y;
        this.wake();
    }

    drag(dx, dy) {
        this.flight = null;
        const perPixel = this.camera.fov / Math.min(this.frame.width, this.frame.height);
        const { ra, dec } = facingPoint(this.camera.orientation);
        const newDec = clamp(dec + dy * perPixel, -88, 88);
        this.camera.orientation = facing(ra + (dx * perPixel) / Math.max(0.15, Math.cos(newDec * RAD)), newDec);
        this.stale = true;
        this.wake();
    }

    /** Keep drifting after a flick. Speeds are in pixels per ms. */
    letGo(speedX, speedY) {
        if (!this.still && Math.hypot(speedX, speedY) > 0.05) this.glide = { x: speedX, y: speedY, at: performance.now() };
        this.wake();
    }

    stopGlide() {
        this.glide = null;
    }

    zoom(factor) {
        this.flight = null;
        this.camera.fov = clamp(this.camera.fov * factor, ZOOM.closest, ZOOM.widest);
        this.stale = true;
        this.wake();
    }

    // ── Lighting up ──────────────────────────────────────────────────────

    /** Milliseconds until the camera stops moving. */
    arrivesIn() {
        return this.flight ? Math.max(0, this.flight.start + this.flight.duration - performance.now()) : 0;
    }

    /** Keep a star dark although it counts as lit, until light() is called for it (or a moment has passed). */
    hold(name, index) {
        this.light(name, index, 1500);
    }

    /** Animate a star that has just been lit. @param after  ms to wait first */
    light(name, index, after = 0) {
        if (this.still) return;
        const shape = constellation(name);
        const joins = shape.lines.some(([, to]) => to === index);
        const start = performance.now() + after;
        this.effects = this.effects.filter((effect) => !(effect.kind === "light" && effect.name === name && effect.index === index));
        this.effects.push({ kind: "light", name, index, start, flareAt: start + (joins ? LINE_MS : 0), end: start + (joins ? LINE_MS : 0) + FLARE_MS });
        this.wake();
    }

    /** Draw a finished constellation again from its first star to its last, then send some meteors across. */
    celebrate(name, after = 0) {
        if (this.still) return;
        const start = performance.now() + after;
        this.effects = this.effects.filter((effect) => effect.kind === "light");
        this.effects.push({ kind: "retrace", name, start, end: start + RETRACE_MS + FLARE_MS });
        const { x, y, width, height } = this.flight?.to.frame ?? this.frame;
        for (let i = 0; i < 7; i++) {
            const begin = start + RETRACE_MS + i * 170 + Math.random() * 160;
            const length = 160 + Math.random() * 220;
            this.effects.push({
                kind: "meteor",
                start: begin,
                end: begin + METEOR_MS,
                path: { x: x + width * (0.25 + Math.random() * 0.75), y: y + height * Math.random() * 0.5, dx: -length, dy: length * 0.62 },
            });
        }
        this.wake();
    }

    /** For paintConstellation: which lines and stars of a constellation are partway through lighting. */
    progressOf(name, now) {
        const shape = constellation(name);
        const lights = this.effects.filter((effect) => effect.kind === "light" && effect.name === name);
        const retrace = this.effects.find((effect) => effect.kind === "retrace" && effect.name === name);
        const last = shape.days - 1;
        const reach = retrace && ((now - retrace.start) / RETRACE_MS) * last;
        return {
            drawnTo: (from, to) => {
                if (retrace) return clamp((reach - from) / Math.max(1, to - from), 0, 1);
                const light = lights.find((effect) => effect.index === to);
                return light ? ease(clamp((now - light.start) / LINE_MS, 0, 1)) : 1;
            },
            flare: (index) => {
                if (retrace) {
                    if (index > reach) return 0;
                    if (!shape.figure.has(index)) return null;
                    const since = (now - retrace.start - (index / last) * RETRACE_MS) / FLARE_MS;
                    return since < 1 ? Math.max(0.001, since) : null;
                }
                const light = lights.find((effect) => effect.index === index);
                return light ? clamp((now - light.flareAt) / FLARE_MS, 0, 1) : null;
            },
        };
    }

    // ── Finding things ───────────────────────────────────────────────────

    /** Where a star is on screen now, or where it will be once the camera lands. */
    positionOf(name, index) {
        const view = this.viewFrom(this.flight?.to ?? { ...this.camera, frame: this.frame });
        return project(view, constellation(name).stars[index].vector);
    }

    /** The star of the focused constellation nearest a point on screen, if one is close enough to mean it. */
    starAt(x, y, within = 20) {
        const { focus } = this.scene;
        if (!focus || !this.size || this.flight) return null;
        const view = this.viewFrom({ ...this.camera, frame: this.frame });
        let best = null;
        constellation(focus).stars.forEach((star, index) => {
            const at = project(view, star.vector);
            const distance = at ? Math.hypot(at[0] - x, at[1] - y) : Infinity;
            if (distance < within && distance < (best?.distance ?? Infinity)) best = { index, x: at[0], y: at[1], distance };
        });
        return best;
    }

    /** The constellation at a point on screen, going by its figure and name. */
    constellationAt(x, y) {
        if (!this.size) return null;
        const named = this.names.find((box) => x > box.left && x < box.right && y > box.top && y < box.bottom);
        if (named) return named.name;
        const view = this.viewFrom({ ...this.camera, frame: this.frame });
        let best = null;
        for (const shape of CONSTELLATIONS) {
            const points = [...shape.figure].map((i) => project(view, shape.stars[i].vector)).filter(Boolean);
            if (points.length < shape.figure.size) continue;
            const [left, right] = [Math.min(...points.map((p) => p[0])) - 18, Math.max(...points.map((p) => p[0])) + 18];
            const [top, bottom] = [Math.min(...points.map((p) => p[1])) - 18, Math.max(...points.map((p) => p[1])) + 18];
            if (x < left || x > right || y < top || y > bottom) continue;
            const distance = Math.min(...points.map((p) => Math.hypot(p[0] - x, p[1] - y)));
            if (distance < (best?.distance ?? Infinity)) best = { name: shape.name, distance };
        }
        return best?.name ?? null;
    }

    // ── Painting ─────────────────────────────────────────────────────────

    viewFrom({ orientation, fov, frame }) {
        const now = new Date();
        const hour = now.getHours() + now.getMinutes() / 60;
        return createView({
            ...this.size,
            frame,
            fov,
            orientation,
            palette: paletteFor(this.theme),
            background: backgroundFor(this.theme, hour),
            sun: sunFor(this.theme, hour),
        });
    }

    currentView() {
        const view = { ...this.camera, frame: this.frame };
        if (this.lean.x || this.lean.y) {
            const { ra, dec } = facingPoint(this.camera.orientation);
            const most = Math.min(2.2, this.camera.fov * 0.035);
            const leaning = facing(ra - (this.lean.x * most) / Math.max(0.3, Math.cos(dec * RAD)), clamp(dec - this.lean.y * most, -89, 89));
            // Near a pole "north up" swings round quickly, so there the camera stays put
            if (Math.abs(dec) < 75 && !this.flight) view.orientation = leaning;
        }
        return this.viewFrom(view);
    }

    /** Move the clouds on, or let them rest for good if this device turns out to have trouble with them. */
    driftClouds(now) {
        const elapsed = now - this.lastTick;
        this.lastTick = now;
        if (this.paintedStill && elapsed < 500) this.wait = mix(this.wait, elapsed, 0.06);
        this.paintedStill = false;
        if (this.still || this.cloudsRest) return;
        this.drift += Math.min(elapsed, 100);
        if (this.wait > LATE_MS) {
            this.cloudsRest = true;
            this.spareIsOld = true; // from now on they're part of it
        }
    }

    paintClouds(g, view) {
        if (view.palette.clouds) paintClouds(g, view, { turn: facingPoint(this.camera.orientation).ra / 360, drift: this.drift });
    }

    wake() {
        this.dirty = true;
        if (this.request === null && this.windows > 0) this.request = requestAnimationFrame(this.tick);
    }

    tick(now) {
        this.request = null;
        if (this.windows === 0) return;

        if (this.flight) this.fly(now);
        if (this.glide) {
            const elapsed = Math.min(40, now - this.glide.at);
            const { x, y } = this.glide;
            this.drag(x * elapsed, y * elapsed);
            const slow = Math.pow(0.996, elapsed);
            this.glide = Math.hypot(x, y) * slow > 0.02 ? { x: x * slow, y: y * slow, at: now } : null;
        }
        const lean = this.lean;
        if (Math.abs(lean.toX - lean.x) + Math.abs(lean.toY - lean.y) > 0.002) {
            lean.x = mix(lean.x, lean.toX, 0.07);
            lean.y = mix(lean.y, lean.toY, 0.07);
            this.stale = true;
        }
        this.effects = this.effects.filter((effect) => effect.end > now);

        this.driftClouds(now);

        const changing = this.stale || this.effects.length > 0;
        if (this.size && this.frame && (changing || this.dirty || now - this.lastPaint > SHIMMER_FRAME_MS)) {
            this.paint(now);
            this.lastPaint = now;
            this.dirty = false;
        }

        // Keep going while there's something to show. When motion is reduced, one frame is enough.
        if (!this.still || this.flight || this.stale || this.spareIsOld) this.request = requestAnimationFrame(this.tick);
    }

    /** Everything that stays the same until the camera or the scene changes. */
    paintBehind(g, view, detail) {
        g.setTransform(this.size.density, 0, 0, this.size.density, 0, 0);
        const pool = this.scene.focus && constellation(this.scene.focus);
        paintBackdrop(g, view, this.field, { detail, pool });
        for (const shape of CONSTELLATIONS) if (!this.scene.lit[shape.name] && shape.name !== this.scene.focus) paintOutline(g, view, shape);
        this.names = this.scene.names ? paintNames(g, view, this.scene.lit, this.sides) : [];
    }

    paint(now) {
        const g = this.context;
        const view = this.currentView();
        const sinceMove = now - this.movedAt;
        const moving = this.stale && sinceMove < MOVING_MS;

        if (moving) {
            const started = performance.now();
            const detail = this.load > EASY_MS ? clamp(EASY_MS / this.load, 0.15, 1) : 1;
            this.paintBehind(g, view, detail);
            // Drawing can also be slow after this function is done, which shows as a late next frame
            this.load = mix(this.load, Math.max((performance.now() - started) / detail, sinceMove - 12), 0.2);
            this.spareIsOld = true;
        } else {
            if (this.stale || this.spareIsOld) {
                this.paintBehind(this.spareContext, view, 1);
                if (this.cloudsRest) this.paintClouds(this.spareContext, view);
                paintGrain(this.spareContext); // only once it stands still, when bands would show
            }
            this.spareIsOld = false;
            this.paintedStill = true;
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.drawImage(this.spare, 0, 0);
            g.setTransform(this.size.density, 0, 0, this.size.density, 0, 0);
        }
        if (this.stale) this.movedAt = now;
        this.stale = false;

        const clock = this.still ? null : now;
        if (clock !== null) paintGlints(g, view, this.field.stars, clock);
        if (moving || !this.cloudsRest) this.paintClouds(g, view);
        for (const shape of CONSTELLATIONS) {
            const lit = this.scene.lit[shape.name] ?? 0;
            const focus = shape.name === this.scene.focus;
            if (lit || focus) paintConstellation(g, view, shape, { lit, focus, now: clock, ...this.progressOf(shape.name, now) });
        }
        for (const effect of this.effects) {
            if (effect.kind === "meteor" && now > effect.start) paintMeteor(g, view, effect.path, (now - effect.start) / METEOR_MS);
        }
    }
}
