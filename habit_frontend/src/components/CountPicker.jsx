import { useId } from "react";
import { suggestStep } from "../lib/days";
import "./CountPicker.css";

/** What the fields hold while someone types becomes numbers only when it's saved. */
export const countingDetails = ({ target, unit, step }) => {
    const goal = Number(target);
    if (!(goal > 1)) return { target: 1, unit: "", step: 1 }; // one turns counting off
    return { target: Math.round(goal), unit: unit.trim(), step: Math.max(1, Math.min(goal, Math.round(Number(step) || suggestStep(goal)))) };
};

/** Null if the numbers make sense. */
export const countingProblem = ({ target }) => (target === null || (Number(target) >= 2 && Number(target) <= 100_000) ? null : "Choose a number from 2 to 100,000");

/**
 * Keep a habit once, or count up to a number.
 * @param value  { target, unit, step }, with target null when it isn't counted
 */
export default function CountPicker({ value, onChange, error }) {
    const id = useId();
    const counted = value.target !== null;
    const set = (field) => (event) => onChange({ ...value, [field]: event.target.value });
    const many = Number(value.target) > 12;

    return (
        <fieldset className="count">
            <legend className="field__label">When is a day done?</legend>
            <label className="choice">
                <input type="radio" name={`${id}-kind`} checked={!counted} onChange={() => onChange({ ...value, target: null })} />
                When I mark it
            </label>
            <label className="choice">
                <input type="radio" name={`${id}-kind`} checked={counted} onChange={() => onChange({ ...value, target: value.target ?? 8, unit: value.unit || "" })} />
                When I've counted up to a number
            </label>
            {counted && (
                <div className="count__fields">
                    <div className="field count__number">
                        <label className="field__label" htmlFor={`${id}-target`}>
                            Number
                        </label>
                        <input
                            id={`${id}-target`}
                            name="target"
                            className="input"
                            type="number"
                            inputMode="numeric"
                            min={2}
                            max={100_000}
                            value={value.target}
                            onChange={(event) => onChange({ ...value, target: event.target.value, step: suggestStep(Number(event.target.value)) })}
                            aria-invalid={Boolean(error)}
                            aria-describedby={error ? `${id}-error` : undefined}
                        />
                    </div>
                    <div className="field count__unit">
                        <label className="field__label" htmlFor={`${id}-unit`}>
                            Of what (optional)
                        </label>
                        <input id={`${id}-unit`} className="input" value={value.unit} onChange={set("unit")} maxLength={30} placeholder="glasses" autoComplete="off" autoCapitalize="none" />
                    </div>
                    {many && (
                        <div className="field count__number">
                            <label className="field__label" htmlFor={`${id}-step`}>
                                Each press adds
                            </label>
                            <input id={`${id}-step`} className="input" type="number" inputMode="numeric" min={1} max={value.target} value={value.step} onChange={set("step")} />
                        </div>
                    )}
                    {error && (
                        <p id={`${id}-error`} className="field__error" role="alert">
                            {error}
                        </p>
                    )}
                </div>
            )}
        </fieldset>
    );
}
