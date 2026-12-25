import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONSTELLATIONS, describeStar, TOTAL_STARS } from "./constellations";
import { axes, between, dot, facing, facingPoint, overheadRA, toVector, turnBetween } from "./geometry";
import { backgroundFor, sunFor } from "./palette";

describe("the constellations", () => {
    it("have one star for each day, and the server agrees on how many", () => {
        const java = readFileSync("../habit_tracker/src/main/java/com/habittracker/habit_tracker/util/Constellations.java", "utf8");
        const server = [...java.matchAll(/new Constellation\("(\w+)", (\d+)\)/g)].map(([, name, days]) => [name, Number(days)]);
        expect(CONSTELLATIONS.map((c) => [c.name, c.stars.length])).toEqual(server);
        expect(TOTAL_STARS).toBe(552);
    });

    it.each(CONSTELLATIONS)("$name finishes its figure on the last day", ({ days, lines, stars }) => {
        expect(Math.max(...lines.flat())).toBe(days - 1);
        expect(new Set(stars.map((star) => star.name)).size).toBe(days);
        // Every star of the figure after the first joins one that's already lit, unless it starts a separate stroke
        const strokes = lines.filter(([from, to]) => from < to);
        expect(strokes).toHaveLength(lines.length);
    });

    it("describe their stars", () => {
        const orion = CONSTELLATIONS.find((c) => c.name === "Orion");
        expect(describeStar("Orion", 0)).toBe("A blue-white star, the brightest in Orion.");
        const betelgeuse = orion.stars.findIndex((star) => star.name === "Betelgeuse");
        expect(describeStar("Orion", betelgeuse)).toBe("A red star, the second brightest in Orion.");
        for (const c of CONSTELLATIONS) c.stars.forEach((_, i) => expect(describeStar(c.name, i)).toMatch(/^An? .+\.$/));
    });

    it("are highest in the month astronomers say", () => {
        const months = Object.fromEntries(CONSTELLATIONS.map((c) => [c.name, c.month]));
        expect(months).toMatchObject({ Orion: "January", Crux: "May", Lyra: "August", Cassiopeia: "November", Scorpius: "July" });
    });
});

describe("the camera", () => {
    const places = [[0, 0], [82, 5], [188, -60], [14, 61], [279, 38], [250, -35], [10, 89], [200, -89]];

    it.each(places)("faces %d, %d with north up and east on the left", (ra, dec) => {
        const [right, up, forward] = axes(facing(ra, dec));
        expect(dot(forward, toVector(ra, dec))).toBeCloseTo(1, 6);
        expect(up[2]).toBeGreaterThanOrEqual(0);
        expect(dot(right, toVector(ra + 1, dec))).toBeLessThan(0);
        const back = facingPoint(facing(ra, dec));
        expect(back.dec).toBeCloseTo(dec, 4);
    });

    it("turns the short way and lands exactly", () => {
        const from = facing(14, 61);
        const to = facing(279, 38);
        const total = turnBetween(from, to);
        expect(turnBetween(from, between(from, to, 0.5))).toBeLessThan(total);
        expect(turnBetween(between(from, to, 1), to)).toBeCloseTo(0, 3);
    });
});

describe("the light", () => {
    const css = readFileSync("src/styles/base.css", "utf8");
    const softText = {
        night: css.match(/:root \{.*?--ink-soft: (#\w{6})/s)[1],
        day: css.match(/data-theme="day"\] \{.*?--ink-soft: (#\w{6})/s)[1],
    };
    const quarters = Array.from({ length: 96 }, (_, i) => i / 4);

    const channels = (colour) => (colour.startsWith("#") ? [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16)) : colour.match(/\d+/g).map(Number));
    const brightness = (colour) => {
        const [r, g, b] = channels(colour).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a, b) => (Math.max(brightness(a), brightness(b)) + 0.05) / (Math.min(brightness(a), brightness(b)) + 0.05);

    it.each(["night", "day"])("leaves words readable on the %s sky at any hour", (theme) => {
        for (const hour of quarters) for (const colour of backgroundFor(theme, hour)) expect(contrast(softText[theme], colour)).toBeGreaterThanOrEqual(4.5);
    });

    it("stays dark all day in the night theme", () => {
        for (const hour of quarters) for (const colour of backgroundFor("night", hour)) expect(brightness(colour)).toBeLessThan(0.03);
    });

    it("has a sun by day, and only in the day theme", () => {
        expect(sunFor("day", 12)).toMatchObject({ strength: 1 });
        expect(sunFor("day", 12).y).toBeLessThan(0.15);
        expect(sunFor("day", 6).gold).toBeGreaterThan(0.7);
        expect(sunFor("day", 23)).toBeNull();
        expect(sunFor("night", 12)).toBeNull();
    });
});

describe("overheadRA", () => {
    it("matches a known sidereal time", () => {
        // Greenwich sidereal time at 0h UT on 1 January 2000 was 6h 39m 52s, which is 99.97 degrees
        const moment = new Date(Date.UTC(2000, 0, 1));
        moment.getTimezoneOffset = () => 0;
        expect(overheadRA(moment)).toBeCloseTo(99.97, 1);
    });
});
