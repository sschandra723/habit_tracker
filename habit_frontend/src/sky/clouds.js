// Thin, high clouds for the daytime sky. They're worked out once from layers of smooth noise, and
// after that only slide past: the picture repeats from left to right, so they never run out.

const WIDTH = 352;
const HEIGHT = 176;

/** Two sheets of the same picture at different heights, so they drift past each other. */
const SHEETS = [
    { size: 0.95, top: 0.02, speed: 5, strength: 0.75, start: 0.15 },
    { size: 1.5, top: -0.1, speed: 11, strength: 0.5, start: 0.6 },
];

/** Random numbers that are the same every time, so the clouds are too. */
function sequence(seed) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Smooth noise from 0 to 1 for x and y from 0 to 1: big soft shapes with ever finer ones on top. */
function layeredNoise(random, columns, rows, layers) {
    const grids = Array.from({ length: layers }, (_, layer) => {
        const width = columns << layer;
        const height = (rows << layer) + 2;
        return { width, height, values: Float32Array.from({ length: width * height }, random) };
    });
    return (x, y) => {
        let sum = 0;
        let weight = 1;
        let total = 0;
        for (const { width, height, values } of grids) {
            const across = (((x % 1) + 1) % 1) * width;
            const down = Math.min(0.9999, Math.max(0, y)) * (height - 2);
            const left = Math.floor(across);
            const above = Math.floor(down);
            const fx = across - left;
            const fy = down - above;
            const sx = fx * fx * (3 - 2 * fx);
            const sy = fy * fy * (3 - 2 * fy);
            const right = (left + 1) % width;
            const top = values[above * width + left] * (1 - sx) + values[above * width + right] * sx;
            const bottom = values[(above + 1) * width + left] * (1 - sx) + values[(above + 1) * width + right] * sx;
            sum += (top * (1 - sy) + bottom * sy) * weight;
            total += weight;
            weight *= 0.52;
        }
        return sum / total;
    };
}

const smooth = (low, high, value) => {
    const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
};

let picture = null;

function clouds() {
    if (picture) return picture;
    picture = document.createElement("canvas");
    picture.width = WIDTH;
    picture.height = HEIGHT;
    const g = picture.getContext("2d");
    const pixels = g.createImageData(WIDTH, HEIGHT);
    const random = sequence(11);
    const shape = layeredNoise(random, 3, 4, 5);
    const bend = layeredNoise(random, 3, 3, 2);
    for (let row = 0; row < HEIGHT; row++) {
        const y = row / HEIGHT;
        const edge = smooth(0, 0.22, y) * smooth(1, 0.72, y); // nothing at the top and bottom, where the picture ends
        for (let column = 0; column < WIDTH; column++) {
            const x = column / WIDTH;
            const pull = bend(x, y) - 0.5;
            const thickness = shape(x + pull * 0.16, y + pull * 0.3);
            const at = (row * WIDTH + column) * 4;
            // The undersides are a little lilac, as if the light came from above
            const shade = smooth(0, 0.09, shape(x + pull * 0.16, y + pull * 0.3 - 0.045) - thickness + 0.02) * 0.5;
            pixels.data[at] = 255 - 30 * shade;
            pixels.data[at + 1] = 255 - 28 * shade;
            pixels.data[at + 2] = 255 - 4 * shade;
            pixels.data[at + 3] = 255 * smooth(0.5, 0.78, thickness) * edge;
        }
    }
    g.putImageData(pixels, 0, 0);
    return picture;
}

/**
 * @param turn   how far round the camera has turned, 0 to 1, so the clouds pass by when it moves
 * @param drift  how long they've been drifting, in ms
 */
export function paintClouds(g, view, { turn = 0, drift = 0 } = {}) {
    const image = clouds();
    for (const { size, top, speed, strength, start } of SHEETS) {
        const height = view.height * size;
        const width = (height * WIDTH) / HEIGHT;
        const along = (start + turn * 2 + (drift / 1000) * (speed / width)) % 1;
        g.globalAlpha = strength * view.palette.clouds;
        for (let x = along * width - width; x < view.width; x += width) g.drawImage(image, x, view.height * top, width, height);
    }
    g.globalAlpha = 1;
}
