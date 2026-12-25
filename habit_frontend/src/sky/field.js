import url from "./data/field.bin?url";
import { toVector } from "./geometry";

// field.bin holds every star down to magnitude 6 (about what the eye can see) and the specks that
// make up the Milky Way. scripts/build-sky-data.py writes it and describes the format.

const TINT_LIMITS = [0, 0.3, 0.65, 1.1];

function read(buffer) {
    const view = new DataView(buffer);
    const starCount = view.getUint16(0, true);
    const speckCount = view.getUint16(2, true);
    let at = 4;

    const place = () => toVector((view.getUint16(at, true) / 65535) * 360, (view.getInt16(at + 2, true) / 32767) * 90);

    const stars = [];
    for (let i = 0; i < starCount; i++, at += 6) {
        const index = view.getUint8(at + 5) / 100 - 0.4;
        const tint = TINT_LIMITS.findIndex((limit) => index < limit);
        stars.push({ vector: place(), magnitude: view.getUint8(at + 4) / 30 - 2, tint: tint === -1 ? 4 : tint });
    }

    const specks = new Float32Array(speckCount * 3);
    for (let i = 0; i < speckCount; i++, at += 4) specks.set(place(), i * 3);

    return { stars, specks };
}

let loading = null;

export function loadField() {
    loading ??= fetch(url)
        .then((response) => response.arrayBuffer())
        .then(read)
        .catch(() => {
            loading = null; // try again next time; the constellations still draw without it
            return { stars: [], specks: new Float32Array() };
        });
    return loading;
}
