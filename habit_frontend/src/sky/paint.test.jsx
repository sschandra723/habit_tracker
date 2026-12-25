import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import MiniFigure from "../components/MiniFigure";
import { CONSTELLATIONS } from "./constellations";
import { facing } from "./geometry";
import { createView, paintConstellation, project } from "./paint";
import { backgroundFor, paletteFor } from "./palette";

/** Stands in for a canvas and remembers every circle drawn on it. */
function fakeCanvas() {
    const circles = [];
    const g = {
        arc: (x, y, radius) => circles.push({ x, y, radius }),
        createRadialGradient: () => ({ addColorStop() {} }),
    };
    for (const name of ["beginPath", "moveTo", "lineTo", "stroke", "fill", "fillRect", "drawImage"]) g[name] = () => {};
    return { g, circles };
}

const screens = {
    desktop: { width: 1440, height: 900, frame: { x: 790, y: 90, width: 600, height: 600 } },
    phone: { width: 390, height: 844, frame: { x: 16, y: 60, width: 358, height: 250 } },
};

/** How big each star of a constellation is drawn when that constellation fills the view. */
function starSizes(shape, screen, lit) {
    const view = createView({
        ...screens[screen],
        orientation: facing(shape.ra, shape.dec),
        fov: shape.radius * 2.6,
        palette: paletteFor("night"),
        background: backgroundFor("night", 22),
    });
    const { g, circles } = fakeCanvas();
    paintConstellation(g, view, shape, { lit, focus: true });
    return shape.stars.map((star) => {
        const [x, y] = project(view, star.vector);
        return Math.max(0, ...circles.filter((circle) => circle.x === x && circle.y === y).map((circle) => circle.radius));
    });
}

describe("a constellation up close", () => {
    beforeEach(() => {
        HTMLCanvasElement.prototype.getContext = () => fakeCanvas().g;
        return () => (HTMLCanvasElement.prototype.getContext = () => null);
    });

    describe.each(Object.keys(screens))("on a %s", (screen) => {
        it.each(CONSTELLATIONS)("shows all $days stars of $name, and lighting one never makes it smaller", (shape) => {
            const toCome = starSizes(shape, screen, 0);
            const lit = starSizes(shape, screen, shape.days);
            expect(Math.min(...toCome)).toBeGreaterThanOrEqual(1.9);
            // The first is left out, because it has a wider ring around it for being next
            for (let i = 1; i < shape.days; i++) expect(lit[i]).toBeGreaterThanOrEqual(toCome[i]);
        });
    });
});

it.each(CONSTELLATIONS)("the small drawing of $name has all $days stars too, $days of them lit at the end", ({ name, days }) => {
    const { container } = render(<MiniFigure name={name} lit={days} />);
    expect(container.querySelectorAll("circle")).toHaveLength(days);
    expect(container.querySelectorAll("circle.is-lit")).toHaveLength(days);
});
