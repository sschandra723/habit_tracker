import { useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import ConstellationPicker from "../components/ConstellationPicker";
import { countingDetails, countingProblem } from "../components/CountPicker";
import HabitFields from "../components/HabitFields";
import SkyWindow from "../components/SkyWindow";
import { useTitle } from "../lib/arrival";
import { EVERY_DAY } from "../lib/dates";
import { suggestConstellation } from "../lib/goals";
import { IDEAS } from "../lib/ideas";
import { constellation } from "../sky/constellations";
import { useHabits } from "../state/habits";
import "./NewHabit.css";

export default function NewHabit() {
    const { habits, today, sky: progress, create } = useHabits();
    const navigate = useNavigate();
    const { key } = useLocation();
    const [params] = useSearchParams();
    useTitle("New habit");
    const [details, setDetails] = useState({ name: "", description: "", schedule: EVERY_DAY, target: null, unit: "", step: 1 });
    const [chosen, setChosen] = useState(() => constellation(params.get("constellation"))?.name ?? null); // null until someone picks
    const [preview, setPreview] = useState(null);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const suggested = useMemo(() => suggestConstellation(habits, { forNewHabit: true }), [habits]);
    const goal = chosen ?? suggested;
    const shape = constellation(preview ?? goal);

    const submit = async (event) => {
        event.preventDefault();
        if (!details.name.trim()) {
            setErrors({ name: "Give the habit a name" });
            event.currentTarget.querySelector("input").focus();
            return;
        }
        const problem = countingProblem(details);
        setErrors(problem ? { target: problem } : {});
        if (problem) {
            event.currentTarget.elements.target.focus();
            return;
        }
        setSaving(true);
        try {
            const habit = await create({ ...details, ...countingDetails(details), name: details.name.trim(), description: details.description.trim(), constellation: goal, startsOn: today });
            navigate("/dashboard", { state: { focus: habit.id }, viewTransition: true });
        } catch (error) {
            setErrors({ ...error.fields, form: error.message });
            setSaving(false);
        }
    };

    // "default" means this is the first page they opened, so there's nothing to go back to
    const cancel = () => (key === "default" ? navigate("/dashboard") : navigate(-1));

    return (
        <div className="split">
            <SkyWindow className="split__sky" look={{ name: shape.name }} focus={shape.name} lit={{}}>
                <div className="sky-caption">
                    <h2>{shape.name}</h2>
                    <p>
                        {shape.days} days, {shape.days} stars
                    </p>
                </div>
            </SkyWindow>
            <main id="page" className="split__page">
                <h1>New habit</h1>
                <form className="form" onSubmit={submit} noValidate>
                    <HabitFields value={details} onChange={setDetails} errors={errors} autoFocus />
                    <Ideas onPick={(idea) => setDetails({ ...details, target: null, unit: "", step: 1, ...idea })} />
                    <ConstellationPicker value={goal} onChange={setChosen} onPreview={setPreview} habits={habits} progress={progress} />
                    {errors.form && !errors.name && !errors.description && !errors.target && (
                        <p className="field__error" role="alert">
                            {errors.form}
                        </p>
                    )}
                    <div className="form__actions">
                        <button type="submit" className="button button--main" disabled={saving}>
                            {saving ? "Creating…" : "Create habit"}
                        </button>
                        <button type="button" className="button" onClick={cancel}>
                            Cancel
                        </button>
                    </div>
                </form>
            </main>
        </div>
    );
}

function Ideas({ onPick }) {
    return (
        <details className="ideas">
            <summary>Need an idea?</summary>
            {IDEAS.map(({ title, habits }) => (
                <section key={title}>
                    <h3>{title}</h3>
                    <ul>
                        {habits.map((idea) => (
                            <li key={idea.name}>
                                <button type="button" className="chip" onClick={() => onPick(idea)}>
                                    {idea.name}
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </details>
    );
}
