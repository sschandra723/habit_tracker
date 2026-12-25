import { useId } from "react";
import CountPicker from "./CountPicker";
import SchedulePicker from "./SchedulePicker";

/** The parts of a habit someone types. @param errors  messages by field name */
export default function HabitFields({ value, onChange, errors = {}, autoFocus = false }) {
    const id = useId();
    const set = (field) => (event) => onChange({ ...value, [field]: event.target.value });

    return (
        <>
            <div className="field">
                <label className="field__label" htmlFor={`${id}-name`}>
                    What do you want to keep up?
                </label>
                <input
                    id={`${id}-name`}
                    className="input"
                    value={value.name}
                    onChange={set("name")}
                    maxLength={100}
                    placeholder="Read 20 pages"
                    autoComplete="off"
                    autoFocus={autoFocus}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? `${id}-name-error` : undefined}
                />
                {errors.name && (
                    <p id={`${id}-name-error`} className="field__error" role="alert">
                        {errors.name}
                    </p>
                )}
            </div>
            <div className="field">
                <label className="field__label" htmlFor={`${id}-note`}>
                    Note to yourself (optional)
                </label>
                <input
                    id={`${id}-note`}
                    className="input"
                    value={value.description}
                    onChange={set("description")}
                    maxLength={255}
                    placeholder="Paper, not a screen"
                    autoComplete="off"
                    aria-invalid={Boolean(errors.description)}
                />
                {errors.description && <p className="field__error">{errors.description}</p>}
            </div>
            <SchedulePicker value={value.schedule} onChange={(schedule) => onChange({ ...value, schedule })} />
            <CountPicker value={value} onChange={onChange} error={errors.target} />
        </>
    );
}
