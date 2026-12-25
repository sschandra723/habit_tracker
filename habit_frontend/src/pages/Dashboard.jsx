import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Celebration from "../components/Celebration";
import HabitRow from "../components/HabitRow";
import Icon from "../components/Icon";
import SkyCaption from "../components/SkyCaption";
import SkyWindow from "../components/SkyWindow";
import { useTitle } from "../lib/arrival";
import { addDays, formatDate, shortDate } from "../lib/dates";
import { afterPress, isDue, isKept, pauseOn } from "../lib/days";
import { currentGoal } from "../lib/goals";
import { currentStreak } from "../lib/streaks";
import { overheadRA } from "../sky/geometry";
import { useAuth } from "../state/auth";
import { useHabits } from "../state/habits";
import { useKeeping } from "../state/keeping";
import { useStartAgain } from "../state/starting";
import "./Dashboard.css";

const DAYS_BACK = 14;
const EVENING = 18;

/** A habit from before goals existed has none for a moment, until the app gives it one. */
const NO_GOAL = { name: "Crux", days: 5, lit: 0, formedOn: null, dates: [] };

export default function Dashboard() {
    const { mode, signOut } = useAuth();
    const { habits, status, unsaved, today, sky: lit, saveNow } = useHabits();
    const startAgain = useStartAgain();
    const location = useLocation();
    const [back, setBack] = useState(0); // how many days before today are being looked at
    const [focusId, setFocusId] = useState(location.state?.focus ?? null);
    const [finished, setFinished] = useState(null);
    const keep = useKeeping(setFinished);
    useTitle("Today");

    const day = addDays(today, -back);
    const due = habits.filter((habit) => isDue(habit, day));
    const paused = habits.filter((habit) => pauseOn(habit, day));
    const resting = habits.filter((habit) => !due.includes(habit) && !paused.includes(habit));
    const kept = due.filter((habit) => isKept(habit, day)).length;

    // Worth a mention in the evening, when there's still time to do something about it
    const atRisk =
        back === 0 && new Date().getHours() >= EVENING
            ? due.filter((habit) => !isKept(habit, day) && currentStreak(habit, day) >= 3).length
            : 0;

    const focused = habits.find((habit) => habit.id === focusId) ?? due.find((habit) => !isKept(habit, day)) ?? due[0] ?? habits[0];
    const goal = focused ? (currentGoal(focused) ?? NO_GOAL) : null;
    const stars = useMemo(() => Object.fromEntries(Object.values(lit).map((entry) => [entry.name, entry.lit])), [lit]);
    const wide = useMemo(() => ({ ra: overheadRA(), dec: 20, fov: 95 }), []);

    const toggle = (habit, button) => {
        keep(habit, day, afterPress(habit, day), button);
        setFocusId(habit.id);
    };


    if (finished) return <Celebration {...finished} back="Back to today" onDone={() => setFinished(null)} />;

    const row = (habit) => (
        <HabitRow
            key={habit.id}
            habit={habit}
            goal={currentGoal(habit) ?? NO_GOAL}
            day={day}
            today={today}
            focused={habit === focused}
            onFocus={() => setFocusId(habit.id)}
            onToggle={(button) => toggle(habit, button)}
        />
    );

    return (
        <div className="split">
            <SkyWindow
                className="split__sky"
                look={goal ? { name: goal.name } : wide}
                focus={goal?.name}
                lit={stars}
                dates={goal?.dates}
                names={!goal}
            >
                {goal && <SkyCaption goal={goal} habitName={focused.name} />}
            </SkyWindow>

            <main id="page" className="split__page today">
                <header className="today__head">
                    <div>
                        <h1>{formatDate(day, { weekday: "long" })}</h1>
                        <p className="today__count">
                            {shortDate(day)}
                            {status === "ready" && habits.length > 0 && (
                                <>
                                    . <Count due={due.length} kept={kept} back={back} paused={paused.length === habits.length} />
                                    {atRisk > 0 && <span> {atRisk === 1 ? "One streak ends" : `${atRisk} streaks end`} at midnight.</span>}
                                </>
                            )}
                        </p>
                    </div>
                    <div className="today__days">
                        <button type="button" className="icon-button" aria-label="The day before" disabled={back >= DAYS_BACK} onClick={() => setBack(back + 1)}>
                            <Icon name="back" />
                        </button>
                        <button type="button" className="icon-button" aria-label="The day after" disabled={back === 0} onClick={() => setBack(back - 1)}>
                            <Icon name="forward" />
                        </button>
                    </div>
                </header>

                <div role="status">
                    {unsaved.stuck && unsaved.count > 0 && (
                        <p className="today__unsaved">
                            {unsaved.count === 1 ? "1 change isn't" : `${unsaved.count} changes aren't`} saved yet. They're safe on this device, and the app keeps trying.{" "}
                            <button type="button" className="link" onClick={saveNow}>
                                Try now
                            </button>
                        </p>
                    )}
                </div>

                {status === "loading" && <Loading />}
                {status === "ready" && habits.length === 0 && (
                    <div className="today__empty">
                        <h2>Nothing in your sky yet</h2>
                        <p>Pick a habit, keep it today, and its first star lights up.</p>
                        <div className="today__choices">
                            <Link to="/select-habits" className="button button--main" viewTransition>
                                Choose from ideas
                            </Link>
                            <Link to="/new" className="button" viewTransition>
                                Write your own
                            </Link>
                        </div>
                    </div>
                )}
                {status === "ready" && habits.length > 0 && (
                    <>
                        <ul className="today__list">{due.map(row)}</ul>
                        {resting.length > 0 && (
                            <section>
                                <h2 className="today__rest">Not due {back ? "that day" : "today"}</h2>
                                <ul className="today__list">{resting.map(row)}</ul>
                            </section>
                        )}
                        {paused.length > 0 && (
                            <section>
                                <header className="today__paused">
                                    <h2 className="today__rest">Paused</h2>
                                    {back === 0 && (
                                        <button type="button" className="link" onClick={() => startAgain(paused)}>
                                            {paused.length === 1 ? "Start again" : "Start them all again"}
                                        </button>
                                    )}
                                </header>
                                <ul className="today__list">{paused.map(row)}</ul>
                            </section>
                        )}
                        <Link to="/new" className="button today__new" viewTransition>
                            <Icon name="plus" />
                            New habit
                        </Link>
                    </>
                )}
                {mode === "demo" && (
                    <p className="today__demo">
                        This is a demo with made-up habits. Try anything: what you change lasts until you close the tab.{" "}
                        <button type="button" className="link" onClick={signOut}>
                            Leave the demo
                        </button>
                    </p>
                )}
            </main>
        </div>
    );
}

function Count({ due, kept, back, paused }) {
    const when = back === 0 ? "today" : back === 1 ? "yesterday" : "that day";
    if (paused) return back ? "Everything was paused." : "Everything is paused.";
    if (due === 0) return back ? `Nothing was due ${when}.` : "Nothing due today.";
    if (kept === due) return due === 1 ? `Kept ${when}.` : `All ${due} kept ${when}.`;
    if (kept === 0) return back ? `${due} ${due === 1 ? "was" : "were"} due, none kept.` : `${due} to keep today.`;
    return `${kept} of ${due} kept ${when}.`;
}

function Loading() {
    return (
        <div className="today__loading" role="status">
            <span className="sr-only">Loading your habits</span>
            {[0, 1, 2].map((i) => (
                <span key={i} />
            ))}
        </div>
    );
}
