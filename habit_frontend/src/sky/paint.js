// Draws the sky onto a canvas. Nothing here remembers anything: everything comes from the view
// (where the camera is and which colours to use), so the same code paints the live sky and the
// pictures people save.

import { CONSTELLATIONS } from "./constellations";
import { axes, RAD, toVector } from "./geometry";

const TAU = Math.PI * 2;

/**
 * @param frame  the part of the canvas the camera is centred on: { x, y, width, height }
 * @param fov    degrees of sky across the shorter side of that frame
 * @param sun    where it stands, from sunFor()
 * @param boost  makes stars bigger, for pictures that will be looked at small
 */
export function createView({ width, height, frame, orientation, fov, palette, background, sun = null, boost = 1 }) {
    const [right, up, forward] = axes(orientation);
    return {
        width,
        height,
        frame,
        palette,
        background,
        sun,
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

function paintSpecks(g, view, specks, detail) {
    const step = 3 * Math.round(1 / detail);
    g.fillStyle = view.palette.speck;
    g.globalAlpha = Math.min(1, Math.max(0.25, (view.fov - 8) / 45));
    const { right: r, up: u, forward: f, cx, cy, scale, width, height } = view;
    for (let i = 0; i < specks.length; i += step) {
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

function paintStars(g, view, stars, detail) {
    // Faintest first, so bright stars end up on top. The list is sorted brightest first.
    for (let i = Math.floor(stars.length * detail) - 1; i >= 0; i--) {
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

const GLINTING = 26; // how many of the brightest stars on screen take part

/** Now and then one of the bright stars glints, each in its own time. */
export function paintGlints(g, view, stars, now) {
    g.lineWidth = 0.9;
    for (let i = 0, found = 0; i < stars.length && found < GLINTING; i++) {
        const at = project(view, stars[i].vector);
        if (!at || !isOn(view, at, 0)) continue;
        found++;
        const strength = (Math.sin(now / (700 + (i % 9) * 130) + i * 2.4) - 0.72) / 0.28;
        if (strength <= 0) continue;
        const [x, y] = at;
        const radius = Math.max(1.2, radiusOf(view, stars[i].magnitude));
        stampGlow(g, view.palette.glow, x, y, radius * (4 + 3 * strength), 0.55 * strength);
        g.strokeStyle = view.palette.tints[stars[i].tint];
        g.globalAlpha = 0.75 * strength;
        const reach = radius * (1.6 + 3 * strength);
        g.beginPath();
        g.moveTo(x - reach, y);
        g.lineTo(x + reach, y);
        g.moveTo(x, y - reach);
        g.lineTo(x, y + reach);
        g.stroke();
    }
    g.globalAlpha = 1;
}

/**
 * Everything that only changes when the camera moves.
 * @param detail  from 0 to 1, how much of the faint background to draw
 * @param pool    a constellation to put some faint light behind
 */
export function paintBackdrop(g, view, field, { detail = 1, pool = null } = {}) {
    const sky = g.createLinearGradient(0, 0, 0, view.height);
    sky.addColorStop(0, view.background[0]);
    sky.addColorStop(0.55, view.background[1]);
    sky.addColorStop(1, view.background[2]);
    g.fillStyle = sky;
    g.fillRect(0, 0, view.width, view.height);

    if (view.sun) paintSun(g, view);
    if (pool) paintPool(g, view, pool);
    paintGrid(g, view);
    paintSpecks(g, view, field.specks, detail);
    paintStars(g, view, field.stars, detail);
}

let grain = null;

/** Noise too faint to see. Without it, dark gradients show up as bands on most screens. */
export function paintGrain(g) {
    if (!grain) {
        grain = document.createElement("canvas");
        grain.width = grain.height = 128;
        const context = grain.getContext("2d");
        const noise = context.createImageData(128, 128);
        noise.data.forEach((_, i, data) => (data[i] = i % 4 === 3 ? Math.random() * 3 : 255)); // up to two steps lighter
        context.putImageData(noise, 0, 0);
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0); // one dot of noise for each dot of the screen
    g.fillStyle = g.createPattern(grain, "repeat");
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.restore();
}

// ── Constellations ───────────────────────────────────────────────────────

/** The sun itself is out of sight behind the haze; this is the light it spreads. */
function paintSun(g, { width, height, frame, sun }) {
    const x = frame.x + frame.width * sun.x;
    const y = height * sun.y;
    const radius = Math.max(width, height) * 0.62;
    const colour = `255, ${Math.round(252 - 46 * sun.gold)}, ${Math.round(247 - 104 * sun.gold)}`;
    const light = g.createRadialGradient(x, y, 0, x, y, radius);
    for (const [stop, strength] of [[0, 0.95], [0.07, 0.72], [0.2, 0.34], [0.45, 0.09], [1, 0]]) {
        light.addColorStop(stop, `rgba(${colour}, ${strength * sun.strength})`);
    }
    g.fillStyle = light;
    g.fillRect(0, 0, width, height);
}

/** A pool of faint light behind the constellation in focus, for depth and to draw the eye there. */
function paintPool(g, view, shape) {
    const at = project(view, toVector(shape.ra, shape.dec));
    if (!at) return;
    const { pool, poolStrength } = view.palette;
    const radius = shape.radius * RAD * view.scale * 1.9;
    const light = g.createRadialGradient(at[0], at[1], 0, at[0], at[1], radius);
    for (const [stop, strength] of [[0, 1], [0.3, 0.78], [0.6, 0.3], [0.82, 0.07], [1, 0]]) {
        light.addColorStop(stop, `rgba(${pool}, ${poolStrength * strength})`);
    }
    g.fillStyle = light;
    g.fillRect(at[0] - radius, at[1] - radius, radius * 2, radius * 2);
}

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

    // Up close, every star that counts has to be easy to find, also the faint ones around the figure.
    // Those get smaller in big constellations, to leave the figure its shape, and where they'd overlap.
    const largest = 1.3 + 1.1 * view.starScale;
    const ringOf = (i) => (shape.figure.has(i) ? size(i) * 0.85 + 0.6 : Math.min(largest, Math.max(1.9, shape.stars[i].room * view.scale * 0.36)));
    // Lighting a star fills its ring, so it never looks smaller than before
    const litSize = (i) => (focus ? Math.max(size(i), ringOf(i)) : size(i));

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
        // Stars still to come are hollow, in the colour they'll have, so nobody takes them for ordinary stars
        g.strokeStyle = palette.unlit;
        g.lineWidth = 1.2;
        for (let i = lit; i < shape.days; i++) {
            if (!visible(i)) continue;
            disc(g, at[i][0], at[i][1], ringOf(i), palette.ring);
            g.stroke();
        }
        if (lit < shape.days && visible(lit)) paintNext(g, view, at[lit], size(lit), now);
    }

    // Everything soft first, so that where stars are close together none of them covers another
    const shining = [];
    for (let i = 0; i < Math.min(lit, shape.days); i++) {
        const progress = flare(i);
        if (!visible(i) || progress === 0) continue; // out of sight, or its light hasn't arrived yet
        const star = { x: at[i][0], y: at[i][1], radius: litSize(i), progress };
        shining.push(star);
        const shimmer = now === null ? 1 : 0.84 + 0.16 * Math.sin(now / 900 + i * 2.4);
        stampGlow(g, palette.litGlow, star.x, star.y, star.radius * (focus ? 5.5 : 4.5), (shape.figure.has(i) ? 0.8 : 0.45) * shimmer);
    }
    if (palette.halo) for (const { x, y, radius } of shining) disc(g, x, y, radius + (focus ? 1.5 : 1), palette.halo);
    for (const { x, y, radius, progress } of shining) {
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

const STICKY = 3; // how much better another side has to be before a name moves there

/**
 * Names of the constellations, brighter for the ones being lit. Each goes on whichever side of its
 * figure covers the fewest stars and lines. Where two names would overlap, the busier one wins.
 *
 * @param sides  a Map to remember which side each name is on, so they don't hop about while the sky turns
 * @returns where each name ended up: [{ name, left, right, top, bottom }]
 */
export function paintNames(g, view, lit, sides) {
    const figures = [];
    const inTheWay = [];
    for (const shape of CONSTELLATIONS) {
        const at = shape.stars.map((star, i) => (shape.figure.has(i) ? project(view, star.vector) : null));
        const points = [...shape.figure].map((i) => at[i]);
        if (points.some((point) => !point) || !points.some((point) => isOn(view, point, 120))) continue;
        inTheWay.push(...points);
        for (const [from, to] of shape.lines) {
            for (const t of [0.17, 0.33, 0.5, 0.67, 0.83]) {
                inTheWay.push([at[from][0] + (at[to][0] - at[from][0]) * t, at[from][1] + (at[to][1] - at[from][1]) * t]);
            }
        }
        const xs = points.map((point) => point[0]);
        const ys = points.map((point) => point[1]);
        figures.push({ shape, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) });
    }

    const progress = ({ shape }) => (lit[shape.name] ?? 0) / shape.days;
    const placed = [];
    g.textAlign = "center";
    g.textBaseline = "top";
    for (const { shape, left, right, top, bottom } of figures.sort((a, b) => progress(b) - progress(a))) {
        const count = lit[shape.name] ?? 0;
        const size = count ? 17 : 14;
        g.font = `400 ${size}px "Kalnia Variable", serif`;
        const half = g.measureText(shape.name).width / 2;
        const [x, y] = [(left + right) / 2, (top + bottom - size) / 2];

        const spots = [
            ["below", x, bottom + 12, 0],
            ["above", x, top - size - 14, 0.4],
            ["right", right + half + 14, y, 0.6],
            ["left", left - half - 14, y, 0.6],
        ].map(([side, cx, y0, cost]) => {
            const box = { name: shape.name, left: cx - half - 5, right: cx + half + 5, top: y0 - 4, bottom: y0 + size + 5 };
            const inside = ([px, py]) => px > box.left && px < box.right && py > box.top && py < box.bottom;
            const cut = box.left < 0 || box.right > view.width || box.top < 0 || box.bottom > view.height;
            return { side, cx, y0, box, cost: cost + inTheWay.filter(inside).length + (cut ? 4 : 0) };
        });
        const free = spots.filter(
            ({ box }) =>
                box.right > 0 && box.left < view.width && !placed.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top),
        );
        if (!free.length) continue;
        const best = free.reduce((a, b) => (b.cost < a.cost ? b : a));
        const before = free.find(({ side }) => side === sides.get(shape.name));
        const spot = before && before.cost < best.cost + STICKY ? before : best;

        sides.set(shape.name, spot.side);
        placed.push(spot.box);
        g.fillStyle = count === shape.days ? view.palette.litLabel : count ? view.palette.label : view.palette.otherLabel;
        g.fillText(shape.name, spot.cx, spot.y0);
    }
    return placed;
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
