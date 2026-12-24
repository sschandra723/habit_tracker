// Draws the sky onto a canvas. Nothing here remembers anything: everything comes from the view
// (where the camera is and which colours to use), so the same code paints the live sky and the
// pictures people save.

import { CONSTELLATIONS } from "./constellations";
import { axes, RAD, toVector } from "./geometry";

const TAU = Math.PI * 2;

/**
 * @param frame  the part of the canvas the camera is centred on: { x, y, width, height }
 * @param fov    degrees of sky across the shorter side of that frame
 * @param boost  makes stars bigger, for pictures that will be looked at small
 */
export function createView({ width, height, frame, orientation, fov, palette, background, boost = 1 }) {
    const [right, up, forward] = axes(orientation);
    return {
        width,
        height,
        palette,
        background,
        fov,
        right,
        up,
        forward,
        cx: frame.x + frame.width / 2,
        cy: frame.y + frame.height / 2,
        scale: Math.min(frame.width, frame.height) / 2 / (2 * Math.tan((fov * RAD) / 4)),
        // Stars look a little bigger up close, but nowhere near in proportion
        starScale: Math.min(1.7, Math.max(0.85, Math.sqrt(50 / fov))) * Math.min(1.15, Math.max(0.8, Math.min(width, height) / 800)) * boost,
    };
}

/** Where a direction lands on the canvas, or null if it's behind the camera. */
export function project(view, v) {
    const { right: r, up: u, forward: f } = view;
    const z = v[0] * f[0] + v[1] * f[1] + v[2] * f[2];
    if (z < -0.4) return null;
    const k = (2 / (1 + z)) * view.scale;
    return [
        view.cx + (v[0] * r[0] + v[1] * r[1] + v[2] * r[2]) * k,
        view.cy - (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) * k,
    ];
}

const isOn = (view, [x, y], margin = 40) => x > -margin && y > -margin && x < view.width + margin && y < view.height + margin;

const radiusOf = (view, magnitude) => Math.max(0.62, (6.6 - magnitude) * 0.45) * view.starScale;

// ── Glows ────────────────────────────────────────────────────────────────

const glows = new Map();

/** A soft round glow, drawn once per colour and stamped from then on. */
function glow([r, g, b]) {
    const key = `${r},${g},${b}`;
    if (!glows.has(key)) {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const g2 = canvas.getContext("2d");
        const gradient = g2.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        gradient.addColorStop(0, `rgba(${key}, 0.9)`);
        gradient.addColorStop(0.18, `rgba(${key}, 0.42)`);
        gradient.addColorStop(0.45, `rgba(${key}, 0.11)`);
        gradient.addColorStop(1, `rgba(${key}, 0)`);
        g2.fillStyle = gradient;
        g2.fillRect(0, 0, size, size);
        glows.set(key, canvas);
    }
    return glows.get(key);
}

function stampGlow(g, colour, x, y, radius, alpha) {
    if (!colour || alpha <= 0) return;
    g.globalAlpha = Math.min(1, alpha);
    g.drawImage(glow(colour), x - radius, y - radius, radius * 2, radius * 2);
    g.globalAlpha = 1;
}

function disc(g, x, y, radius, fill) {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, radius, 0, TAU);
    g.fill();
}

// ── The sky behind everything ────────────────────────────────────────────

const GRID = (() => {
    const lines = [];
    for (let ra = 0; ra < 360; ra += 15) lines.push(Array.from({ length: 51 }, (_, i) => toVector(ra, -75 + i * 3)));
    for (let dec = -75; dec <= 75; dec += 15) lines.push(Array.from({ length: 121 }, (_, i) => toVector(i * 3, dec)));
    return lines;
})();

function paintGrid(g, view) {
    g.strokeStyle = view.palette.grid;
    g.lineWidth = 1;
    g.beginPath();
    for (const line of GRID) {
        let drawing = false;
        for (const point of line) {
            const at = project(view, point);
            if (!at || !isOn(view, at, 400)) {
                drawing = false;
                continue;
            }
            if (drawing) g.lineTo(at[0], at[1]);
            else g.moveTo(at[0], at[1]);
            drawing = true;
        }
    }
    g.stroke();
}

function paintSpecks(g, view, specks) {
    g.fillStyle = view.palette.speck;
    g.globalAlpha = Math.min(1, Math.max(0.25, (view.fov - 8) / 45));
    const { right: r, up: u, forward: f, cx, cy, scale, width, height } = view;
    for (let i = 0; i < specks.length; i += 3) {
        const x = specks[i], y = specks[i + 1], z = specks[i + 2];
        const depth = x * f[0] + y * f[1] + z * f[2];
        if (depth < -0.2) continue;
        const k = (2 / (1 + depth)) * scale;
        const sx = cx + (x * r[0] + y * r[1] + z * r[2]) * k;
        if (sx < 0 || sx > width) continue;
        const sy = cy - (x * u[0] + y * u[1] + z * u[2]) * k;
        if (sy < 0 || sy > height) continue;
        const size = i % 4 === 0 ? 1.5 : 1.1;
        g.fillRect(sx, sy, size, size);
    }
    g.globalAlpha = 1;
}

function paintStars(g, view, stars) {
    // Faintest first, so bright stars end up on top. The list is sorted brightest first.
    for (let i = stars.length - 1; i >= 0; i--) {
        const star = stars[i];
        const at = project(view, star.vector);
        if (!at || !isOn(view, at)) continue;
        const [x, y] = at;
        const radius = radiusOf(view, star.magnitude);
        const colour = view.palette.tints[star.tint];
        g.globalAlpha = Math.min(1, Math.max(0.46, 1.6 - star.magnitude * 0.185));
        if (radius < 1) {
            g.fillStyle = colour;
            g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        } else {
            disc(g, x, y, radius, colour);
        }
        if (star.magnitude < 2) stampGlow(g, view.palette.glow, x, y, radius * 6, 0.4 - star.magnitude * 0.12);
    }
    g.globalAlpha = 1;
}

/** Everything that only changes when the camera moves. */
export function paintBackdrop(g, view, field) {
    const sky = g.createLinearGradient(0, 0, 0, view.height);
    sky.addColorStop(0, view.background[0]);
    sky.addColorStop(0.55, view.background[1]);
    sky.addColorStop(1, view.background[2]);
    g.fillStyle = sky;
    g.fillRect(0, 0, view.width, view.height);

    paintGrid(g, view);
    paintSpecks(g, view, field.specks);
    paintStars(g, view, field.stars);
}

// ── Constellations ───────────────────────────────────────────────────────

/** A line between two stars that stops short of both, the way star charts draw them. */
function strokeBetween(g, a, b, gapA, gapB, until = 1) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    if (length <= gapA + gapB) return;
    const end = gapA + (length - gapA - gapB) * until;
    g.moveTo(a[0] + (dx / length) * gapA, a[1] + (dy / length) * gapA);
    g.lineTo(a[0] + (dx / length) * end, a[1] + (dy / length) * end);
}

/** The bare outline of a constellation nobody is working on. */
export function paintOutline(g, view, shape) {
    g.strokeStyle = view.palette.otherFigure;
    g.lineWidth = 1;
    g.beginPath();
    for (const [from, to] of shape.lines) {
        const a = project(view, shape.stars[from].vector);
        const b = project(view, shape.stars[to].vector);
        if (a && b && (isOn(view, a) || isOn(view, b))) strokeBetween(g, a, b, 5, 5);
    }
    g.stroke();
}

/**
 * A constellation someone is lighting.
 *
 * @param lit      how many of its stars are lit
 * @param focus    show the stars still to come, and which one is next
 * @param now      a clock in ms for the slow shimmer, or null to hold still
 * @param drawnTo  (from, to) => how much of a lit line to draw, 0 to 1
 * @param flare    (index) => null, or how far through its lighting-up a star is, 0 to 1
 */
export function paintConstellation(g, view, shape, { lit, focus = false, now = null, drawnTo = () => 1, flare = () => null }) {
    const { palette } = view;
    const at = shape.stars.map((star) => project(view, star.vector));
    const size = (i) => radiusOf(view, shape.stars[i].magnitude) * (shape.figure.has(i) ? 1.25 : 0.85) + (shape.figure.has(i) ? 1 : 0.35);
    const visible = (i) => at[i] && isOn(view, at[i]);

    const stroke = (lines, style, width) => {
        g.strokeStyle = style;
        g.lineWidth = width;
        g.lineCap = "round";
        g.beginPath();
        for (const [from, to, amount] of lines) strokeBetween(g, at[from], at[to], size(from) + 4, size(to) + 4, amount);
        g.stroke();
    };

    const joined = shape.lines.filter(([from, to]) => at[from] && at[to] && (visible(from) || visible(to)));
    if (focus) stroke(joined.map(([from, to]) => [from, to, 1]), palette.figure, 1);
    stroke(
        joined.filter(([, to]) => to < lit).map(([from, to]) => [from, to, drawnTo(from, to)]).filter(([, , amount]) => amount > 0),
        palette.lit,
        focus ? 1.6 : 1.1,
    );

    if (focus) {
        // Stars still to come are open rings, so they can't be confused with ordinary stars
        g.strokeStyle = palette.unlit;
        for (let i = lit; i < shape.days; i++) {
            if (!visible(i)) continue;
            const [x, y] = at[i];
            const radius = shape.figure.has(i) ? size(i) * 0.85 + 0.6 : 1.9;
            g.globalAlpha = shape.figure.has(i) ? 0.95 : 0.6;
            g.lineWidth = 1;
            disc(g, x, y, radius, palette.ring);
            g.stroke();
        }
        g.globalAlpha = 1;
        if (lit < shape.days && visible(lit)) paintNext(g, view, at[lit], size(lit), now);
    }

    for (let i = 0; i < Math.min(lit, shape.days); i++) {
        if (!visible(i)) continue;
        const [x, y] = at[i];
        const progress = flare(i);
        if (progress === 0) continue; // its light hasn't arrived yet
        const radius = size(i);
        const shimmer = now === null ? 1 : 0.84 + 0.16 * Math.sin(now / 900 + i * 2.4);
        stampGlow(g, palette.litGlow, x, y, radius * (focus ? 5.5 : 4.5), (shape.figure.has(i) ? 0.8 : 0.45) * shimmer);
        disc(g, x, y, radius, palette.lit);
        if (focus) disc(g, x, y, radius * 0.45, palette.litCore);
        if (progress !== null) paintFlare(g, view, x, y, progress);
    }
}

/** A ring that breathes around the star today would light. */
function paintNext(g, view, [x, y], radius, now) {
    const phase = now === null ? 0.35 : (now % 2600) / 2600;
    const spread = Math.min(1, phase / 0.75);
    disc(g, x, y, 1.8, view.palette.lit);
    g.strokeStyle = view.palette.lit;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(x, y, radius + 5, 0, TAU);
    g.stroke();
    g.globalAlpha = (1 - spread) * 0.8;
    g.beginPath();
    g.arc(x, y, radius + 5 + spread * 16, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
}

/** The moment a star lights: four spikes, like a bright star through a telescope, and a widening ring. */
function paintFlare(g, view, x, y, progress) {
    const fade = 1 - progress;
    const burst = 1 - Math.pow(fade, 3);
    stampGlow(g, view.palette.litGlow, x, y, 30 + 46 * burst, fade * 1.1);
    g.strokeStyle = view.palette.lit;
    g.globalAlpha = fade;
    g.lineWidth = 0.5 + 2 * fade;
    const reach = 14 + 48 * burst;
    g.beginPath();
    g.moveTo(x - reach, y);
    g.lineTo(x + reach, y);
    g.moveTo(x, y - reach);
    g.lineTo(x, y + reach);
    g.stroke();
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(x, y, 8 + 38 * burst, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
}

/** Names of all the constellations, brighter for the ones being lit. Where two would overlap, the busier one wins. */
export function paintNames(g, view, lit) {
    const placed = [];
    const shapes = [...CONSTELLATIONS].sort((a, b) => (lit[b.name] ?? 0) / b.days - (lit[a.name] ?? 0) / a.days);
    g.textAlign = "center";
    g.textBaseline = "top";
    for (const shape of shapes) {
        const count = lit[shape.name] ?? 0;
        const points = [...shape.figure].map((i) => project(view, shape.stars[i].vector));
        if (points.some((p) => !p)) continue;
        const xs = points.map((p) => p[0]);
        const ys = points.map((p) => p[1]);
        const x = (Math.min(...xs) + Math.max(...xs)) / 2;
        const size = count ? 17 : 14;
        g.font = `400 ${size}px "Kalnia Variable", serif`;
        const half = g.measureText(shape.name).width / 2 + 6;

        // Below the figure if there's room, otherwise above it
        const spot = [Math.max(...ys) + 12, Math.min(...ys) - size - 14].find(
            (y) => isOn(view, [x, y]) && !placed.some((other) => Math.abs(other.x - x) < other.half + half && Math.abs(other.y - y) < 21),
        );
        if (spot === undefined) continue;
        placed.push({ x, y: spot, half });
        g.fillStyle = count === shape.days ? view.palette.lit : count ? view.palette.label : view.palette.otherLabel;
        g.fillText(shape.name, x, spot);
    }
}

/** A streak that crosses the sky and burns out. */
export function paintMeteor(g, view, { x, y, dx, dy }, progress) {
    const colour = view.palette.litGlow ?? [37, 52, 168];
    const head = Math.min(1, progress * 1.4);
    const tail = Math.max(0, progress * 1.4 - 0.4);
    const from = [x + dx * tail, y + dy * tail];
    const to = [x + dx * head, y + dy * head];
    const gradient = g.createLinearGradient(...from, ...to);
    gradient.addColorStop(0, `rgba(${colour.join(",")}, 0)`);
    gradient.addColorStop(1, `rgba(${colour.join(",")}, ${0.95 * (1 - progress)})`);
    g.strokeStyle = gradient;
    g.lineWidth = 2;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(...from);
    g.lineTo(...to);
    g.stroke();
}
