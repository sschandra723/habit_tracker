// Two ways of drawing the same sky.
//
// "night" is the sky itself: nearly black, with the stars you've lit in gold. "day" is how
// astronomers used to study it by daylight, on glass negatives, with black stars on a pale plate
// and notes in blue ink.

const NIGHT = {
    // Star tints from hottest to coolest, kept close to white so that gold only ever means "yours"
    tints: ["#c4cfe9", "#dae0ed", "#e4e3e1", "#e3dbd1", "#dfd2c7"],
    glow: [200, 212, 240],
    speck: "rgba(172, 184, 214, 0.5)",
    grid: "rgba(150, 166, 206, 0.09)",
    pool: [84, 106, 168],
    figure: "rgba(160, 175, 212, 0.32)",
    otherFigure: "rgba(160, 175, 212, 0.16)",
    unlit: "rgba(232, 196, 124, 0.85)",
    lit: "#e8c47c",
    litCore: "#fdf1d6",
    litGlow: [232, 196, 124],
    label: "rgba(170, 183, 214, 0.85)",
    otherLabel: "rgba(160, 173, 204, 0.5)",
    ring: "#0b0e17",
};

const DAY = {
    tints: ["#1a2147", "#1a2147", "#1a2147", "#1a2147", "#1a2147"],
    glow: null,
    speck: "rgba(52, 66, 122, 0.34)",
    grid: "rgba(37, 52, 168, 0.12)",
    pool: null,
    figure: "rgba(37, 52, 168, 0.32)",
    otherFigure: "rgba(37, 52, 168, 0.16)",
    unlit: "rgba(37, 52, 168, 0.7)",
    lit: "#2534a8",
    litCore: "#2534a8",
    litGlow: null,
    label: "rgba(37, 52, 168, 0.85)",
    otherLabel: "rgba(26, 33, 71, 0.45)",
    ring: "#e9eef3",
};

export const paletteFor = (theme) => (theme === "day" ? DAY : NIGHT);

// The night sky follows the clock, but stays dark all day: only the light near the horizon changes.
// Each entry is an hour, then the colour overhead, halfway down and at the horizon.
const HOURS = [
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

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** Three colours for the sky's background, top to bottom. */
export function backgroundFor(theme, hour) {
    if (theme === "day") return ["#d9e2ec", "#e6ecf2", "#f1f4f7"];
    const next = HOURS.findIndex(([h]) => h > hour);
    const from = HOURS[next - 1];
    const to = HOURS[next];
    const t = (hour - from[0]) / (to[0] - from[0]);
    return [1, 2, 3].map((i) => {
        const a = channels(from[i]);
        const b = channels(to[i]);
        return `rgb(${a.map((v, c) => Math.round(v + (b[c] - v) * t)).join(", ")})`;
    });
}
