import DATA from "./data/constellations.json";
import { flatten, toVector } from "./geometry";

const NOTES = {
    Crux: "The Southern Cross. Its long arm points towards the south celestial pole, and sailors have steered by it for centuries.",
    Triangulum: "A small, narrow triangle between Andromeda and Aries. The Triangulum Galaxy sits just off its tip.",
    Aries: "The ram whose golden fleece Jason went looking for.",
    Lyra: "The lyre of Orpheus. Its first star, Vega, is one of the brightest in the whole night sky.",
    Cassiopeia: "A boastful queen on her throne. Five bright stars make a W you can spot in seconds.",
    Orion: "The hunter. The three stars of his belt point down to Sirius, the brightest star in the night sky.",
    Scorpius: "The scorpion that killed Orion. They sit on opposite sides of the sky, so one sets as the other rises.",
    Hercules: "The kneeling hero. The four stars that make his body are called the Keystone.",
    Perseus: "He is carrying Medusa's head. One of its eyes is Algol, a star that dims every three days or so.",
    Andromeda: "The princess Perseus rescued. The galaxy named after her is the farthest thing most people ever see without a telescope.",
    Ophiuchus: "The serpent bearer. The Sun crosses him every December, but he was left out of the twelve signs of the zodiac.",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * The month a constellation is highest in the sky at about 9 pm. On 20 March the ninth hour of
 * right ascension is highest then, and the sky moves on by two hours a month.
 */
function bestMonth(ra) {
    const monthsAfterMarch20 = (ra / 15 - 9) / 2;
    return MONTHS[Math.floor((((2 + 20 / 31 + monthsAfterMarch20) % 12) + 12) % 12)];
}

/** Star colours follow temperature. The catalogue gives a colour index: low is hot and blue, high is cool and red. */
function colourOf(index) {
    if (index < -0.02) return "blue-white";
    if (index < 0.3) return "white";
    if (index < 0.58) return "yellow-white";
    if (index < 0.81) return "yellow";
    if (index < 1.4) return "orange";
    return "red";
}

/** How far a star is from its nearest neighbour in the same constellation, in radians. */
function roomAround(star, stars) {
    const [x, y, z] = star.vector;
    return Math.min(...stars.filter((other) => other !== star).map(({ vector: [ox, oy, oz] }) => Math.hypot(x - ox, y - oy, z - oz)));
}

/** Smallest first. Each has exactly as many stars as it takes days, in the order they light up. */
export const CONSTELLATIONS = DATA.map((c) => {
    const stars = c.stars.map(([ra, dec, magnitude, index, rank, name, designation]) => ({
        vector: toVector(ra, dec),
        magnitude,
        colour: colourOf(index),
        rank,
        name,
        designation,
        flat: flatten(ra, dec, c.ra, c.dec),
    }));
    for (const star of stars) star.room = roomAround(star, stars);
    const figure = new Set(c.lines.flat());
    return { ...c, stars, figure, note: NOTES[c.name], month: bestMonth(c.ra) };
});

const byName = new Map(CONSTELLATIONS.map((c) => [c.name, c]));

/** Undefined for a name this version doesn't know. */
export const constellation = (name) => byName.get(name);

export const TOTAL_STARS = CONSTELLATIONS.reduce((sum, c) => sum + c.days, 0);

const ORDINALS = ["", "", "second ", "third ", "fourth ", "fifth ", "sixth "];

/** One true sentence about a star, from the catalogue. */
export function describeStar(name, index) {
    const star = byName.get(name).stars[index];
    const article = star.colour === "orange" ? "An" : "A";
    if (star.rank > 0 && star.rank < ORDINALS.length) return `${article} ${star.colour} star, the ${ORDINALS[star.rank]}brightest in ${name}.`;
    if (star.name.startsWith("HIP")) return `${article} ${star.colour} star with no name, only a catalogue number.`;
    return `${article} ${star.colour} star in ${name}.`;
}
