import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SkyWindow from "../components/SkyWindow";
import { useTitle } from "../lib/arrival";
import { EVERY_DAY } from "../lib/dates";
import { suggestConstellation } from "../lib/goals";
import { IDEAS } from "../lib/ideas";
import { constellation } from "../sky/constellations";
import { useHabits } from "../state/habits";
import "./NewHabit.css";

const ALL = IDEAS.flatMap((group) => group.habits);

/** Give each new habit the next constellation nobody is using, smallest first. */
function pairUp(names, habits, today) {
    const taken = [...habits];
    return names.map((name) => {
        const shape = suggestConstellation(taken, { forNewHabit: true });
        taken.push({ completedDates: [], goals: [{ constellation: shape, startedOn: today }] });
        return { ...ALL.find((idea) => idea.name === name), schedule: EVERY_DAY, constellation: shape, startsOn: today };
    });
}

/** Where a new account starts: tap a few ideas and go. */
export default function SelectHabits() {
    const { habits, today, create } = useHabits();
    const navigate = useNavigate();
    useTitle("Choose your habits");
    const [picked, setPicked] = useState([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const mine = useMemo(() => new Set(habits.map((habit) => habit.name.toLowerCase())), [habits]);
    const pairs = useMemo(() => pairUp(picked, habits, today), [picked, habits, today]);
    const latest = pairs.at(-1);
    const shape = constellation(latest?.constellation ?? suggestConstellation(habits, { forNewHabit: true }));

    const toggle = (name) => setPicked((now) => (now.includes(name) ? now.filter((other) => other !== name) : [...now, name]));

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            // One after another, so they end up in the order they were picked
            for (const habit of pairs) {
                await create(habit);
                setPicked((now) => now.filter((name) => name !== habit.name));
            }
            navigate("/dashboard", { viewTransition: true });
        } catch (problem) {
            setError(problem.message);
            setSaving(false);
        }
    };

    return (
        <div className="split">
            <SkyWindow className="split__sky" look={{ name: shape.name }} focus={shape.name} lit={{}}>
                <div className="sky-caption">
                    <h2>{shape.name}</h2>
                    <p>{latest ? `${latest.name} will light this one, in ${shape.days} days` : `${shape.days} days, ${shape.days} stars`}</p>
                </div>
            </SkyWindow>
            <main id="page" className="split__page">
                <h1>What would you like to keep up?</h1>
                <p className="start__hint">Two or three is plenty to begin with. Each gets a constellation of its own, and you can change everything later.</p>
                {IDEAS.map(({ title, habits: ideas }) => (
                    <section key={title} className="idea-group">
                        <h2>{title}</h2>
                        <ul>
                            {ideas.map(({ name }) => {
                                const have = mine.has(name.toLowerCase()) && !picked.includes(name);
                                return (
                                    <li key={name}>
                                        <button type="button" className="chip" aria-pressed={picked.includes(name)} disabled={have || saving} onClick={() => toggle(name)}>
                                            {name}
                                            {have && <span className="sr-only">, already one of your habits</span>}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                ))}
                {error && (
                    <p className="field__error" role="alert">
                        {error}
                    </p>
                )}
                <div className="start__actions">
                    <button type="button" className="button button--main" disabled={!picked.length || saving} onClick={save}>
                        {saving ? "Creating…" : picked.length < 2 ? "Create habit" : `Create ${picked.length} habits`}
                    </button>
                    <Link to="/new" className="button" viewTransition>
                        Write your own
                    </Link>
                </div>
            </main>
        </div>
    );
}
