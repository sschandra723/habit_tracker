import { download, fileName } from "../lib/download";
import { paintClouds } from "./clouds";
import { CONSTELLATIONS, constellation } from "./constellations";
import { loadField } from "./field";
import { facing } from "./geometry";
import { createView, paintBackdrop, paintConstellation, paintOutline } from "./paint";
import { backgroundFor, paletteFor, sunFor } from "./palette";

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 84;

/** Shorten text until it fits on one line. */
function fit(g, text, width) {
    if (g.measureText(text).width <= width) return text;
    let end = text.length;
    while (end > 1 && g.measureText(`${text.slice(0, end).trimEnd()}…`).width > width) end--;
    return `${text.slice(0, end).trimEnd()}…`;
}

/** A finished constellation as a picture, 1080 by 1350, with what it took written underneath. */
async function drawPoster({ name, detail, theme }) {
    const [field] = await Promise.all([
        loadField(),
        document.fonts.load('400 100px "Kalnia Variable"'),
        document.fonts.load('500 36px "Anek Latin Variable"'),
    ]);
    const shape = constellation(name);
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const g = canvas.getContext("2d");

    const day = theme === "day";
    const hour = day ? 7 : 22; // soon after sunrise, or in the dark
    const view = createView({
        width: WIDTH,
        height: HEIGHT,
        frame: { x: MARGIN, y: MARGIN, width: WIDTH - 2 * MARGIN, height: HEIGHT - 420 },
        orientation: facing(shape.ra, shape.dec),
        fov: Math.max(12, shape.radius * 2.35),
        palette: paletteFor(theme),
        background: backgroundFor(theme, hour),
        sun: sunFor(theme, hour),
        boost: 1.55,
    });
    paintBackdrop(g, view, field, { pool: shape });
    if (day) paintClouds(g, view);
    for (const other of CONSTELLATIONS) if (other !== shape) paintOutline(g, view, other);
    paintConstellation(g, view, shape, { lit: shape.days, focus: true });

    const ground = day ? "247, 248, 253" : "11, 14, 23";
    const fade = g.createLinearGradient(0, HEIGHT - 430, 0, HEIGHT - 230);
    fade.addColorStop(0, `rgba(${ground}, 0)`);
    fade.addColorStop(1, `rgba(${ground}, 0.94)`);
    g.fillStyle = fade;
    g.fillRect(0, HEIGHT - 430, WIDTH, 430);

    g.textBaseline = "alphabetic";
    g.fillStyle = day ? "#1d2349" : "#e1e5ee";
    g.font = '400 108px "Kalnia Variable", serif';
    g.fillText(name, MARGIN - 4, HEIGHT - 168);
    g.font = '500 38px "Anek Latin Variable", sans-serif';
    g.fillText(fit(g, detail, WIDTH - 2 * MARGIN), MARGIN, HEIGHT - 106);
    g.fillStyle = day ? "#444c74" : "#9ca6bb";
    g.font = '450 28px "Anek Latin Variable", sans-serif';
    g.fillText("HabitTracker", MARGIN, HEIGHT - 58);

    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

/** Offer the picture to other apps on a phone, or save it as a file everywhere else. */
export async function savePicture({ name, detail, theme }) {
    const blob = await drawPoster({ name, detail, theme });
    const file = new File([blob], `${fileName(name)}.png`, { type: "image/png" });
    const onPhone = window.matchMedia("(pointer: coarse)").matches;
    if (onPhone && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file] });
            return;
        } catch (error) {
            if (error.name === "AbortError") return; // they closed the share sheet
        }
    }
    download(file.name, blob);
}
