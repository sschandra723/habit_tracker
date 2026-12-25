import { useId } from "react";
import { currentGoal } from "../lib/goals";
import { CONSTELLATIONS } from "../sky/constellations";
import MiniFigure from "./MiniFigure";
import "./ConstellationPicker.css";

/**
 * All eleven constellations, smallest first.
 *
 * @param habits     used to say which ones are taken or finished
 * @param progress   the whole sky's progress, by name
 * @param onPreview  (name or null) => void, while pointing at one
 */
export default function ConstellationPicker({ value, onChange, onPreview, habits, progress, forHabit = null, legend = "Which constellation?" }) {
    const group = useId();

    const statusOf = (name) => {
        const goals = habits.filter((habit) => habit.id !== forHabit).map(currentGoal);
        if (goals.some((goal) => goal?.name === name && !goal.formedOn)) return "In use";
        return progress[name]?.formedOn ? "Formed" : null;
    };

    return (
        <fieldset className="picker" onPointerLeave={() => onPreview?.(null)}>
            <legend className="field__label">{legend}</legend>
            <p className="field__hint">One star for each day you keep it.</p>
            <div className="picker__options">
                {CONSTELLATIONS.map(({ name, days }) => {
                    const status = statusOf(name);
                    return (
                        <label
                            key={name}
                            className="picker__option"
                            onPointerEnter={(event) => event.pointerType === "mouse" && onPreview?.(name)}
                        >
                            <input type="radio" name={group} value={name} checked={value === name} onChange={() => onChange(name)} />
                            <MiniFigure name={name} lit={value === name ? days : 0} />
                            <span className="picker__name">{name}</span>
                            <span className="picker__days">{days} days</span>
                            {status && <span className="picker__status">{status}</span>}
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
}
