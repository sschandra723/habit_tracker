import { constellation } from "../sky/constellations";
import "./SkyCaption.css";

/** What the window is showing, in words. */
export default function SkyCaption({ goal, habitName, children }) {
    const next = constellation(goal.name).stars[goal.lit];
    return (
        <div className="sky-caption">
            <h2>{goal.name}</h2>
            <p>
                {goal.formedOn ? `All ${goal.days} stars lit by ${habitName}` : `${goal.lit} of ${goal.days} stars lit by ${habitName}`}
                {!goal.formedOn && <span className="sky-caption__next">{goal.lit === goal.days - 1 ? `One star to go: ${next.name}` : `Next star: ${next.name}`}</span>}
            </p>
            {children}
        </div>
    );
}
