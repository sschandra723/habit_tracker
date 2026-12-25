import { constellation } from "../sky/constellations";
import "./MiniFigure.css";

const WIDTH = 96;
const HEIGHT = 72;
const PADDING = 7;

const layouts = new Map();

/** The figure's stars fitted into the box, worked out once for each constellation. */
function layoutOf(name) {
    if (!layouts.has(name)) {
        const shape = constellation(name);
        const figure = [...shape.figure].sort((a, b) => a - b);
        const xs = figure.map((i) => shape.stars[i].flat[0]);
        const ys = figure.map((i) => shape.stars[i].flat[1]);
        const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        const scale = Math.min((WIDTH - 2 * PADDING) / (right - left), (HEIGHT - 2 * PADDING) / (bottom - top));
        const place = (i) => {
            const [x, y] = shape.stars[i].flat;
            return [WIDTH / 2 + (x - (left + right) / 2) * scale, HEIGHT / 2 + (y - (top + bottom) / 2) * scale];
        };
        layouts.set(name, {
            lines: shape.lines.map(([from, to]) => ({ to, from: place(from), at: place(to) })),
            stars: figure.map((i) => ({ i, at: place(i), radius: Math.max(1.5, 3.7 - shape.stars[i].magnitude * 0.5) })),
        });
    }
    return layouts.get(name);
}

/** A constellation's figure, small. Lit stars and lines take the accent colour. */
export default function MiniFigure({ name, lit = 0 }) {
    const { lines, stars } = layoutOf(name);
    return (
        <svg className="figure" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
            {lines.map(({ to, from, at }, i) => (
                <line key={i} className={to < lit ? "is-lit" : ""} x1={from[0]} y1={from[1]} x2={at[0]} y2={at[1]} />
            ))}
            {stars.map(({ i, at, radius }) => (
                <circle key={i} className={i < lit ? "is-lit" : ""} cx={at[0]} cy={at[1]} r={radius} />
            ))}
        </svg>
    );
}
