import { constellation } from "../sky/constellations";
import "./Brand.css";

const shape = constellation("Cassiopeia");
const points = [...shape.figure].map((i) => shape.stars[i].flat);
const xs = points.map(([x]) => x);
const ys = points.map(([, y]) => y);
const left = Math.min(...xs);
const top = Math.min(...ys);
const scale = 26 / (Math.max(...xs) - left);
const at = (i) => shape.stars[i].flat.map((v, axis) => (v - (axis ? top : left)) * scale + (axis ? 5 : 3));

/** The five bright stars of Cassiopeia, where they really are. */
export default function Brand() {
    return (
        <span className="brand">
            <svg viewBox="0 0 32 22" aria-hidden="true">
                {shape.lines.map(([from, to]) => {
                    const [x1, y1] = at(from);
                    const [x2, y2] = at(to);
                    return <line key={`${from}-${to}`} x1={x1} y1={y1} x2={x2} y2={y2} />;
                })}
                {[...shape.figure].map((i) => {
                    const [cx, cy] = at(i);
                    return <circle key={i} cx={cx} cy={cy} r="2.5" />;
                })}
            </svg>
            HabitTracker
        </span>
    );
}
