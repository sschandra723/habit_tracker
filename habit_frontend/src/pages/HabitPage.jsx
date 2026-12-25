import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Calendar from "../components/Calendar";
import Celebration from "../components/Celebration";
import ConstellationPicker from "../components/ConstellationPicker";
import { countingDetails, countingProblem } from "../components/CountPicker";
import Counter from "../components/Counter";
import Dialog from "../components/Dialog";
import HabitFields from "../components/HabitFields";
import Icon from "../components/Icon";
import MarkButton from "../components/MarkButton";
import MiniFigure from "../components/MiniFigure";
import PauseDialog from "../components/PauseDialog";
import Reminder from "../components/Reminder";
import SkyCaption from "../components/SkyCaption";
import SkyWindow from "../components/SkyWindow";
import { useTitle } from "../lib/arrival";
import { addDays, describeSchedule, shortDate } from "../lib/dates";
import { amountOn, describePause, isDue, isKept, nextPause, pauseOn } from "../lib/days";
import { currentGoal, goalHistory, suggestConstellation } from "../lib/goals";
import { bestStreak, currentStreak, dueAndKept } from "../lib/streaks";
import { constellation } from "../sky/constellations";
import { useHabits } from "../state/habits";
import { useKeeping } from "../state/keeping";
import { useStartAgain } from "../state/starting";
import { useToast } from "../state/toasts";
import "./HabitPage.css";
import "./NewHabit.css";

export default function HabitPage() {
    const { id } = useParams();
    const { habits, status } = useHabits();
    const found = habits.find((h) => String(h.id) === id);

    // A habit that has just been deleted stays on screen until the next page is ready
    const [last, setLast] = useState(null);
    if (found && found !== last) setLast(found);
    const habit = found ?? (String(last?.id) === id ? last : null);
    useTitle(habit?.name ?? "Habit");

    if (habit) return <Habit key={habit.id} habit={habit} />;
    return (
        <div className="split">
            <SkyWindow className="split__sky" look={{ ra: 300, dec: 30, fov: 80 }} lit={{}} names />
            <main id="page" className="split__page">
                {status === "loading" ? (
                    <h1>Loading…</h1>
                ) : (
                    <>
                        <h1>That habit isn't here</h1>
                        <p className="page-note">It may have been deleted, or it belongs to another account.</p>
                        <Link to="/dashboard" className="button button--main" viewTransition>
                            Back to today
                        </Link>
                    </>
                )}
            </main>
        </div>
    );
}

function Habit({ habit }) {
    const { habits, today, sky: progress } = useHabits();
    const [params, setParams] = useSearchParams();
    const [editing, setEditing] = useState(false);
    const [finished, setFinished] = useState(null);
    const [picked, setPicked] = useState(null); // the next constellation, null until someone picks one
    const [preview, setPreview] = useState(null); // the one being pointed at
    const keep = useKeeping(setFinished);

    const goal = currentGoal(habit) ?? { name: "Crux", days: 5, lit: 0, formedOn: null, dates: [] };
    const choosing = params.has("choose");
    const stopChoosing = () => {
        setPicked(null);
        setPreview(null);
        setFinished(null);
        setParams({}, { replace: true });
    };

    if (finished && !choosing) return <Celebration {...finished} back="Back to the habit" onDone={() => setFinished(null)} />;

    const chosen = picked ?? suggestConstellation(habits);
    const looking = choosing ? (preview ?? chosen) : goal.name;
    const shown = looking === goal.name ? null : constellation(looking);
    const stars = Object.fromEntries(Object.values(progress).map((entry) => [entry.name, entry.lit]));

    return (
        <div className="split">
            <SkyWindow className="split__sky" look={{ name: shown?.name ?? goal.name }} focus={shown?.name ?? goal.name} lit={stars} dates={shown ? progress[shown.name]?.dates : goal.dates}>
                {shown ? (
                    <div className="sky-caption">
                        <h2>{shown.name}</h2>
                        <p>
                            {shown.days} days, {shown.days} stars
                        </p>
                    </div>
                ) : (
                    <SkyCaption goal={goal} habitName={habit.name} />
                )}
            </SkyWindow>
            <main id="page" className="split__page habit-page">
                <Link to="/dashboard" className="habit-page__back" viewTransition>
                    <Icon name="back" />
                    Today
                </Link>
                {choosing ? (
                    <Choose habit={habit} goal={goal} chosen={chosen} onChoose={setPicked} onPreview={setPreview} onDone={stopChoosing} />
                ) : editing ? (
                    <Edit habit={habit} onDone={() => setEditing(false)} />
                ) : (
                    <Overview
                        habit={habit}
                        goal={goal}
                        today={today}
                        onKeep={(day, how, button) => keep(habit, day, how, button)}
                        onEdit={() => setEditing(true)}
                        onChoose={() => setParams({ choose: "" }, { replace: true })}
                    />
                )}
            </main>
        </div>
    );
}

// ── Looking at a habit ───────────────────────────────────────────────────

function Overview({ habit, goal, today, onKeep, onEdit, onChoose }) {
    const [deleting, setDeleting] = useState(false);
    const [pausing, setPausing] = useState(false);
    const kept = habit.completedDates;
    const done = kept.includes(today);
    const due = isDue(habit, today);

    const facts = useMemo(() => {
        const began = [habit.createdOn, kept[0]].filter(Boolean).sort()[0] ?? today;
        const month = addDays(today, -29);
        const recent = dueAndKept(habit, began > month ? began : month, today);
        return {
            streak: currentStreak(habit, today),
            best: bestStreak(habit, today),
            recent: recent.due ? Math.round((recent.met / recent.due) * 100) : null,
        };
    }, [habit, kept, today]);

    const formed = goalHistory(habit).filter((past) => past.formedOn);
    const days = (count) => `${count} ${count === 1 ? "day" : "days"}`;

    return (
        <>
            <h1>{habit.name}</h1>
            <p className="page-note">
                {describeSchedule(habit.schedule)}
                {habit.description && `. ${habit.description}`}
            </p>

            <Paused habit={habit} today={today} />

            {habit.target ? (
                <Counter key={today} habit={habit} day={today} about={todaysCount(habit, goal, today)} onSet={(how, button) => onKeep(today, how, button)} />
            ) : (
                <div className="habit-page__today">
                    <MarkButton large kept={done} label={`${habit.name}, ${done ? "kept today" : "not kept yet today"}`} onToggle={(event) => onKeep(today, { kept: !done }, event.currentTarget)} />
                    <p>
                        <strong>{done ? "Kept today" : due ? "Not kept yet today" : "Not due today"}</strong>
                        <span>{todaysStar(goal, done, today)}</span>
                    </p>
                </div>
            )}

            <dl className="facts">
                <div>
                    <dt>Streak</dt>
                    <dd>{days(facts.streak)}</dd>
                </div>
                <div>
                    <dt>Best streak</dt>
                    <dd>{days(facts.best)}</dd>
                </div>
                <div>
                    <dt>In total</dt>
                    <dd>{days(kept.length)}</dd>
                </div>
                <div>
                    <dt>Last 30 days</dt>
                    <dd>{facts.recent === null ? "Just started" : `${facts.recent}%`}</dd>
                </div>
            </dl>

            <Calendar habit={habit} today={today} onToggle={(day, keepIt, button) => onKeep(day, habit.target ? { kept: keepIt, amount: keepIt ? habit.target : 0 } : { kept: keepIt }, button)} />

            <section>
                <h2>Constellations</h2>
                <ul className="shapes">
                    {!goal.formedOn && (
                        <li>
                            <MiniFigure name={goal.name} lit={goal.lit} />
                            <p>
                                <strong>{goal.name}</strong>
                                <span>
                                    {goal.lit} of {goal.days} stars
                                </span>
                                <button type="button" className="link" onClick={onChoose}>
                                    Change
                                </button>
                            </p>
                        </li>
                    )}
                    {formed.toReversed().map((past) => (
                        <li key={past.name + past.startedOn}>
                            <MiniFigure name={past.name} lit={past.days} />
                            <p>
                                <strong>{past.name}</strong>
                                <span>Formed on {shortDate(past.formedOn, today)}</span>
                            </p>
                        </li>
                    ))}
                </ul>
                {goal.formedOn && (
                    <button type="button" className="button button--main" onClick={onChoose}>
                        Choose the next constellation
                    </button>
                )}
            </section>

            <Reminder habit={habit} />

            <div className="habit-page__actions">
                <button type="button" className="button" onClick={onEdit}>
                    Edit habit
                </button>
                <button type="button" className="button" onClick={() => setPausing(true)}>
                    {pauseOn(habit, today) ? "Change the pause" : "Pause"}
                </button>
                <button type="button" className="button button--danger" onClick={() => setDeleting(true)}>
                    Delete
                </button>
            </div>
            {pausing && <PauseDialog habit={habit} onDone={() => setPausing(false)} />}
            {deleting && <Delete habit={habit} onCancel={() => setDeleting(false)} />}
        </>
    );
}

/** Says when a habit rests, now or soon, and lets it start again. */
function Paused({ habit, today }) {
    const startAgain = useStartAgain();
    const [busy, setBusy] = useState(false);
    const now = pauseOn(habit, today);
    const pause = now ?? nextPause(habit, today);
    if (!pause) return null;

    const start = async () => {
        setBusy(true);
        await startAgain([habit], now ? undefined : "The pause was called off.");
        setBusy(false);
    };

    return (
        <p className="habit-page__paused">
            {now ? `Paused ${describePause(pause, today)}. Your streak waits.` : `Paused from ${shortDate(pause.from, today)} ${describePause(pause, today)}.`}{" "}
            <button type="button" className="link" disabled={busy} onClick={start}>
                {now ? "Start again today" : "Call it off"}
            </button>
        </p>
    );
}

/** The same for a habit that's counted. */
function todaysCount(habit, goal, today) {
    if (isKept(habit, today)) return todaysStar(goal, true, today);
    const left = habit.target - amountOn(habit, today);
    if (goal.formedOn) return `${left.toLocaleString()} to go today`;
    return `${left.toLocaleString()} to go, and ${constellation(goal.name).stars[goal.lit].name} lights up`;
}

/** What today did for the constellation, or would do. */
function todaysStar(goal, done, today) {
    const { stars } = constellation(goal.name);
    if (goal.formedOn && goal.formedOn !== today) return "It counts towards the next constellation you choose";
    if (done) return goal.formedOn ? `That finished ${goal.name}` : `That lit ${stars[Math.max(0, goal.lit - 1)].name}`;
    return `It lights ${stars[goal.lit].name}`;
}

function Delete({ habit, onCancel }) {
    const { remove } = useHabits();
    const toast = useToast();
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const count = habit.completedDates.length;

    const confirm = async () => {
        setBusy(true);
        setError(null);
        try {
            await remove(habit.id);
            toast({ message: `${habit.name} was deleted.` });
            navigate("/dashboard", { replace: true, viewTransition: true });
        } catch (problem) {
            setError(problem.message);
            setBusy(false);
        }
    };

    return (
        <Dialog title={`Delete ${habit.name}?`} confirm={busy ? "Deleting…" : "Delete habit"} cancel="Keep it" danger busy={busy} error={error} onConfirm={confirm} onCancel={onCancel}>
            <p>
                {count === 0
                    ? "Nothing has been kept yet, so only the habit itself goes."
                    : `The ${count === 1 ? "day" : `${count} days`} you kept, and the stars ${count === 1 ? "it" : "they"} lit, will be deleted too.`}{" "}
                This can't be undone.
            </p>
        </Dialog>
    );
}

// ── Changing it ──────────────────────────────────────────────────────────

function Edit({ habit, onDone }) {
    const { update } = useHabits();
    const [details, setDetails] = useState({ name: habit.name, description: habit.description, schedule: habit.schedule, target: habit.target, unit: habit.unit, step: habit.step });
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        if (!details.name.trim()) {
            setErrors({ name: "Give the habit a name" });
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
            await update(habit.id, { ...details, ...countingDetails(details), name: details.name.trim(), description: details.description.trim() });
            onDone();
        } catch (error) {
            setErrors({ ...error.fields, form: error.message });
            setSaving(false);
        }
    };

    return (
        <>
            <h1>Edit habit</h1>
            <form className="form" onSubmit={submit} noValidate>
                <HabitFields value={details} onChange={setDetails} errors={errors} autoFocus />
                {errors.form && !errors.name && !errors.description && !errors.target && (
                    <p className="field__error" role="alert">
                        {errors.form}
                    </p>
                )}
                <div className="form__actions">
                    <button type="submit" className="button button--main" disabled={saving}>
                        {saving ? "Saving…" : "Save changes"}
                    </button>
                    <button type="button" className="button" onClick={onDone}>
                        Cancel
                    </button>
                </div>
            </form>
        </>
    );
}

function Choose({ habit, goal, chosen, onChoose, onPreview, onDone }) {
    const { habits, sky: progress, chooseConstellation } = useHabits();
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError(null);
        try {
            await chooseConstellation(habit.id, chosen);
            onDone();
        } catch (problem) {
            setError(problem.message);
            setSaving(false);
        }
    };

    return (
        <>
            <h1>{goal.formedOn ? "What's next?" : "Change constellation"}</h1>
            {!goal.formedOn && goal.lit > 0 && (
                <p className="page-note">
                    The {goal.lit === 1 ? "star" : `${goal.lit} stars`} you've lit in {goal.name} will stay lit, and you can come back to it.
                </p>
            )}
            <form className="form" onSubmit={submit}>
                <ConstellationPicker
                    value={chosen}
                    onChange={onChoose}
                    onPreview={onPreview}
                    habits={habits}
                    progress={progress}
                    forHabit={habit.id}
                    legend={`What should ${habit.name} light?`}
                />
                {error && (
                    <p className="field__error" role="alert">
                        {error}
                    </p>
                )}
                <div className="form__actions">
                    <button type="submit" className="button button--main" disabled={saving || chosen === goal.name}>
                        {saving ? "Saving…" : `Start ${chosen}`}
                    </button>
                    <button type="button" className="button" onClick={onDone}>
                        {goal.formedOn ? "Not now" : `Keep ${goal.name}`}
                    </button>
                </div>
            </form>
        </>
    );
}
