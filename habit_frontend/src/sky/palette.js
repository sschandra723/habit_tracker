// Two ways of drawing the same sky.
//
// "night" is nearly black, with the stars you've lit in gold. "day" is the sky in daylight: the
// ordinary stars are only faint glints in it, and the ones you've lit still shine.

const NIGHT = {
    // Star tints from hottest to coolest, kept close to white so that gold only ever means "yours"
    tints: ["#c4cfe9", "#dae0ed", "#e4e3e1", "#e3dbd1", "#dfd2c7"],
    glow: [200, 212, 240],
    speck: "rgba(172, 184, 214, 0.5)",
    grid: "rgba(150, 166, 206, 0.09)",
    pool: "84, 106, 168",
    poolStrength: 0.17,
    figure: "rgba(160, 175, 212, 0.32)",
    otherFigure: "rgba(160, 175, 212, 0.16)",
    unlit: "rgba(232, 196, 124, 0.85)",
    lit: "#e8c47c",
    litCore: "#fdf1d6",
    litGlow: [232, 196, 124],
    litLabel: "#e8c47c",
    label: "rgba(170, 183, 214, 0.85)",
    otherLabel: "rgba(160, 173, 204, 0.5)",
    ring: "#0b0e17",
};

const DAY = {
    tints: ["#ffffff", "#ffffff", "#ffffff", "#ffffff", "#ffffff"],
    glow: [255, 255, 255],
    speck: "rgba(255, 255, 255, 0.5)",
    grid: "rgba(255, 255, 255, 0.3)",
    pool: "255, 255, 255",
    poolStrength: 0.34,
    clouds: 1,
    figure: "rgba(58, 72, 170, 0.36)",
    otherFigure: "rgba(255, 255, 255, 0.55)",
    unlit: "rgba(58, 72, 170, 0.85)",
    lit: "#ea8c00",
    litCore: "#ffb52b",
    litGlow: [255, 172, 48],
    litLabel: "#8a4a00",
    halo: "rgba(255, 255, 255, 0.9)",
    label: "rgba(44, 55, 128, 0.95)",
    otherLabel: "rgba(58, 70, 145, 0.62)",
    ring: "#ffffff",
};

export const paletteFor = (theme) => (theme === "day" ? DAY : NIGHT);

// Both skies follow the clock. Each entry is an hour, then the colour overhead, halfway down and
// at the horizon.

/** Dark all day long: only the light near the horizon changes. */
const NIGHT_HOURS = [
    [0, "#06080e", "#0a0d16", "#111726"],
    [4.5, "#070910", "#0b0f1a", "#151b2c"],
    [6, "#080b14", "#121422", "#2c2231"],
    [7, "#090d17", "#151827", "#372a30"],
    [9, "#0a0f1a", "#0f1726", "#1a2a3e"],
    [16, "#0a0f1a", "#0f1726", "#1a2a3e"],
    [17.75, "#090c16", "#161624", "#3a292b"],
    [18.75, "#080a13", "#121320", "#2c212c"],
    [20.5, "#07090f", "#0b0e18", "#141a29"],
    [24, "#06080e", "#0a0d16", "#111726"],
];

/** Light all night long: sunrise, clear blue, a golden evening, and lilac after dark. */
const DAY_HOURS = [
    [0, "#c3c8ee", "#dcd5f0", "#f3dfe8"],
    [5, "#c1cbf0", "#e6d8ec", "#fbdfd2"],
    [6.5, "#b9cff6", "#f3d9e6", "#ffdcba"],
    [8.5, "#a6cdfb", "#cfe2fd", "#ffeae4"],
    [12, "#9ccbfb", "#c4e1fd", "#e9f5ff"],
    [15.5, "#a3cbfb", "#cde2fd", "#ffebdf"],
    [17.5, "#b4c7f5", "#f2d6e4", "#ffd5ab"],
    [19, "#bcc0ee", "#e4cde8", "#fcd3ca"],
    [21, "#c0c6ee", "#dcd3f0", "#f5dbe5"],
    [24, "#c3c8ee", "#dcd5f0", "#f3dfe8"],
];

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** Three colours for the sky's background, top to bottom. */
export function backgroundFor(theme, hour) {
    const hours = theme === "day" ? DAY_HOURS : NIGHT_HOURS;
    const next = hours.findIndex(([h]) => h > hour);
    const from = hours[next - 1];
    const to = hours[next];
    const t = (hour - from[0]) / (to[0] - from[0]);
    return [1, 2, 3].map((i) => {
        const a = channels(from[i]);
        const b = channels(to[i]);
        return `rgb(${a.map((v, c) => Math.round(v + (b[c] - v) * t)).join(", ")})`;
    });
}

const SUNRISE = 5.5;
const SUNSET = 19;

/**
 * Where the sun is in the daytime sky: x from left to right, y from top to bottom, both from 0 to 1,
 * and how golden its light is. Null when it isn't up.
 */
export function sunFor(theme, hour) {
    if (theme !== "day" || hour <= SUNRISE || hour >= SUNSET) return null;
    const passed = (hour - SUNRISE) / (SUNSET - SUNRISE);
    const height = Math.sin(Math.PI * passed);
    return { x: 0.12 + 0.76 * passed, y: 1 - 0.92 * height, gold: Math.pow(1 - height, 1.5), strength: Math.min(1, height * 5) };
}
