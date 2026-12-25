// Two ways of drawing the same sky.
//
// "night" is the sky itself: lapis blue, with the stars you've lit in gold. "day" is how
// astronomers used to study it by daylight, on glass negatives, with black stars on a pale plate
// and notes in blue ink.

const NIGHT = {
    // Star tints from hottest to coolest, kept close to white so that gold only ever means "yours"
    tints: ["#cdd9ff", "#e9edff", "#f8f4f0", "#fbead4", "#f8dcc2"],
    glow: [220, 228, 255],
    speck: "rgba(196, 207, 255, 0.6)",
    grid: "rgba(160, 176, 255, 0.11)",
    figure: "rgba(178, 190, 255, 0.3)",
    otherFigure: "rgba(178, 190, 255, 0.17)",
    unlit: "rgba(190, 201, 255, 0.75)",
    lit: "#f5cb5f",
    litCore: "#fff3cf",
    litGlow: [245, 203, 95],
    label: "rgba(178, 190, 255, 0.8)",
    otherLabel: "rgba(178, 190, 255, 0.45)",
    ring: "#111a52",
};

const DAY = {
    tints: ["#1a2147", "#1a2147", "#1a2147", "#1a2147", "#1a2147"],
    glow: null,
    speck: "rgba(52, 66, 122, 0.34)",
    grid: "rgba(37, 52, 168, 0.12)",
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

// The night sky follows the clock. Each entry is an hour, then the colour overhead, halfway
// down and at the horizon.
const HOURS = [
    [0, "#0b1144", "#111a58", "#1c2978"],
    [4.5, "#0d1449", "#151f64", "#2b3488"],
    [6, "#121a5a", "#333a8a", "#a8718f"],
    [7, "#162168", "#3f4f9f", "#d69a86"],
    [9, "#15226e", "#243f9c", "#4f7bd0"],
    [16, "#15226e", "#243f9c", "#5580d2"],
    [17.75, "#141d62", "#40408f", "#d08e76"],
    [18.75, "#111859", "#322f83", "#a55f86"],
    [20.5, "#0d1449", "#182068", "#33388c"],
    [24, "#0b1144", "#111a58", "#1c2978"],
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
