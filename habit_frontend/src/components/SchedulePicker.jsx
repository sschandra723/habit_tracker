import { describeSchedule, WEEKDAYS } from "../lib/dates";
import "./SchedulePicker.css";

/** Seven day buttons. At least one always stays on. */
export default function SchedulePicker({ value, onChange }) {
    const toggle = (day) => {
        const next = value.includes(day) ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b);
        if (next.length) onChange(next);
    };

    return (
        <fieldset className="field schedule">
            <legend className="field__label">Which days?</legend>
            <div className="schedule__days">
                {WEEKDAYS.map(({ iso, letter, long }) => (
                    <button key={iso} type="button" className="schedule__day" aria-label={long} aria-pressed={value.includes(iso)} onClick={() => toggle(iso)}>
                        {letter}
                    </button>
                ))}
            </div>
            <p className="field__hint" aria-live="polite">
                {describeSchedule(value)}
                {value.length < 7 && ". Days off don't break your streak."}
            </p>
        </fieldset>
    );
}
