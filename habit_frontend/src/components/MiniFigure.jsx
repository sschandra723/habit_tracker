import { constellation } from "../sky/constellations";
import "./MiniFigure.css";

const WIDTH = 96;
const HEIGHT = 72;
const PADDING = 4;

const layouts = new Map();

/** Every star of a constellation, one for each day, fitted into the box. Worked out once for each. */
function layoutOf(name) {
    if (!layouts.has(name)) {
        const shape = constellation(name);
        const xs = shape.stars.map((star) => star.flat[0]);
        const ys = shape.stars.map((star) => star.flat[1]);
        const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        const scale = Math.min((WIDTH - 2 * PADDING) / (right - left), (HEIGHT - 2 * PADDING) / (bottom - top));
        const place = (i) => [WIDTH / 2 + (xs[i] - (left + right) / 2) * scale, HEIGHT / 2 + (ys[i] - (top + bottom) / 2) * scale];
        const around = shape.days > 30 ? 0.8 : 1.5; // stars that aren't on the figure's lines
        layouts.set(name, {
            lines: shape.lines.map(([from, to]) => ({ to, from: place(from), at: place(to) })),
            stars: shape.stars.map((star, i) => ({ at: place(i), inFigure: shape.figure.has(i), radius: shape.figure.has(i) ? Math.max(1.5, 3.7 - star.magnitude * 0.5) : around })),
        });
    }
    return layouts.get(name);
}

/** A constellation, small. Lit stars and lines take the accent colour. */
export default function MiniFigure({ name, lit = 0 }) {
    const { lines, stars } = layoutOf(name);
    return (
        <svg className="figure" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
            {lines.map(({ to, from, at }, i) => (
                <line key={i} className={to < lit ? "is-lit" : ""} x1={from[0]} y1={from[1]} x2={at[0]} y2={at[1]} />
            ))}
            {stars.map(({ at, inFigure, radius }, i) => (
                <circle key={i} className={i < lit ? "is-lit" : inFigure ? "" : "is-around"} cx={at[0]} cy={at[1]} r={radius} />
            ))}
        </svg>
    );
}
