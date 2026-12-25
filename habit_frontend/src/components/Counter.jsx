import { useState } from "react";
import { afterPress, amountOn, amountText, isKept } from "../lib/days";
import MarkButton from "./MarkButton";
import "./Counter.css";

const MOST = 1_000_000;

/**
 * Today's count, large: press the ring to add, or set it exactly.
 * @param about  what the day does for the constellation
 * @param onSet  ({ kept, amount }, button) => void
 */
export default function Counter({ habit, day, about, onSet }) {
    const amount = amountOn(habit, day);
    const kept = isKept(habit, day);
    const step = habit.step ?? 1;
    const [typed, setTyped] = useState(null); // what's in the field while it's being changed

    const change = (next, event) => {
        const exact = Math.min(MOST, Math.max(0, next));
        if (exact !== amount) onSet({ kept: exact >= habit.target, amount: exact }, event.currentTarget);
    };
    const finish = (event) => {
        if (typed !== null && typed !== "") change(Math.round(Number(typed)), event);
        setTyped(null);
    };

    return (
        <div className="counter">
            <MarkButton
                large
                kept={kept}
                share={amount / habit.target}
                count={amount}
                label={`${habit.name}, ${kept ? "kept today" : "not kept yet today"}, ${amountText(habit, amount)}`}
                onToggle={(event) => onSet(afterPress(habit, day), event.currentTarget)}
            />
            <div className="counter__words">
                <strong>{amountText(habit, amount)}</strong>
                <span>{about}</span>
            </div>
            <div className="counter__exact">
                <button type="button" className="counter__step" aria-label={`Take ${step} away`} disabled={amount === 0} onClick={(event) => change(amount - step, event)}>
                    −
                </button>
                <input
                    className="input"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    aria-label="Done today"
                    value={typed ?? amount}
                    onFocus={(event) => event.target.select()}
                    onChange={(event) => setTyped(event.target.value)}
                    onBlur={finish}
                    onKeyDown={(event) => event.key === "Enter" && finish(event)}
                />
                <button type="button" className="counter__step" aria-label={`Add ${step}`} onClick={(event) => change(amount + step, event)}>
                    +
                </button>
            </div>
        </div>
    );
}
