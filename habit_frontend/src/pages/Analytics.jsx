import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import YearSky, { firstDayShown } from "../components/YearSky";
import { useTitle } from "../lib/arrival";
import { addDays, formatDate, WEEKDAYS } from "../lib/dates";
import { byWeek, byWeekday, dayByDay, hardestWeekday, shareOf } from "../lib/insights";
import { bestStreak, currentStreak } from "../lib/streaks";
import { useHabits } from "../state/habits";
import "./Analytics.css";

const RANGES = [
    { days: 30, label: "30 days", before: "the 30 days before" },
    { days: 90, label: "90 days", before: "the 90 days before" },
    { days: 365, label: "1 year", before: "the year before" },
];

const percent = (share) => `${Math.round(share * 100)}%`;
const days = (count) => `${count} ${count === 1 ? "day" : "days"}`;

export default function Analytics() {
    const { habits, status, today } = useHabits();
    const [range, setRange] = useState(RANGES[0]);
    useTitle("Insights");

    const year = useMemo(() => dayByDay(habits, firstDayShown(today), today), [habits, today]);
    const anything = habits.some((habit) => habit.completedDates.length > 0);

    if (status !== "ready" || !anything) {
        return (
            <main id="page" className="insights">
                <h1>Insights</h1>
                {status === "loading" ? (
                    <p className="insights__empty">Loading…</p>
                ) : (
                    <>
                        <p className="insights__empty">Once you've kept a few days, this page shows how the year is going, which days are hardest and how each habit is doing.</p>
                        <Link to="/dashboard" className="button button--main" viewTransition>
                            Go to today
                        </Link>
                    </>
                )}
            </main>
        );
    }

    return (
        <main id="page" className="insights">
            <h1>Insights</h1>

            <section>
                <h2>The past year</h2>
                <YearSky days={year} />
                <Months year={year} />
            </section>

            <div className="insights__range" role="group" aria-labelledby="range">
                <h2 id="range">The last</h2>
                {RANGES.map((option) => (
                    <button key={option.days} type="button" className="chip" aria-pressed={range === option} onClick={() => setRange(option)}>
                        {option.label}
                    </button>
                ))}
            </div>

            <Period habits={habits} today={today} range={range} />
        </main>
    );
}

/** Everything the range buttons control. */
function Period({ habits, today, range }) {
    const { share, change, weekdays, hardest } = useMemo(() => {
        const from = addDays(today, 1 - range.days);
        const now = dayByDay(habits, from, today);
        const before = shareOf(dayByDay(habits, addDays(from, -range.days), addDays(from, -1)));
        const current = shareOf(now);
        const shares = byWeekday(now);
        return {
            share: current,
            change: before === null || current === null ? null : Math.round(current * 100) - Math.round(before * 100),
            weekdays: shares,
            hardest: hardestWeekday(shares),
        };
    }, [habits, today, range]);

    return (
        <>
            <div className="insights__pair">
                <section>
                    <h2>Kept overall</h2>
                    <p className="insights__hero">{share === null ? "Nothing due" : percent(share)}</p>
                    <p className="insights__soft">
                        {share === null
                            ? "There was nothing to keep in this time."
                            : change === null
                              ? "of the days you planned."
                              : change === 0
                                ? `of the days you planned, the same as ${range.before}.`
                                : `of the days you planned, ${Math.abs(change)} ${Math.abs(change) === 1 ? "point" : "points"} ${change > 0 ? "up on" : "down on"} ${range.before}.`}
                    </p>
                </section>
                <section>
                    <h2>{hardest ? `${WEEKDAYS[hardest.iso - 1].long}s are the hardest` : "Share kept on each weekday"}</h2>
                    <WeekdayBars shares={weekdays} />
                </section>
            </div>

            <section>
                <h2>Habit by habit</h2>
                <HabitTable habits={habits} today={today} range={range} />
            </section>
        </>
    );
}

function WeekdayBars({ shares }) {
    return (
        <ol className="bars">
            {shares.map((share, i) => (
                <li key={WEEKDAYS[i].iso}>
                    <span className="bars__value">{share === null ? "–" : percent(share)}</span>
                    <span className="bars__slot">
                        <span className="bars__bar" style={{ height: `${(share ?? 0) * 100}%` }} />
                    </span>
                    <span className="bars__name">
                        {WEEKDAYS[i].short}
                        <span className="sr-only">{share === null ? ", nothing due" : ""}</span>
                    </span>
                </li>
            ))}
        </ol>
    );
}

function HabitTable({ habits, today, range }) {
    const rows = useMemo(
        () =>
            habits.map((habit) => {
                const span = dayByDay([habit], addDays(today, 1 - range.days), today);
                return {
                    habit,
                    streak: currentStreak(habit.completedDates, habit.schedule, today),
                    best: bestStreak(habit.completedDates, habit.schedule, today),
                    due: span.reduce((sum, day) => sum + day.due, 0),
                    kept: span.reduce((sum, day) => sum + day.kept, 0),
                    weeks: byWeek(dayByDay([habit], addDays(today, 1 - 12 * 7), today)),
                };
            }),
        [habits, today, range],
    );

    return (
        <table className="habits-table">
            <thead>
                <tr>
                    <th scope="col">Habit</th>
                    <th scope="col">Streak</th>
                    <th scope="col">Best streak</th>
                    <th scope="col">Kept</th>
                    <th scope="col">Last 12 weeks</th>
                </tr>
            </thead>
            <tbody>
                {rows.map(({ habit, streak, best, due, kept, weeks }) => (
                    <tr key={habit.id}>
                        <th scope="row">
                            <Link to={`/habit/${habit.id}`} viewTransition>
                                {habit.name}
                            </Link>
                        </th>
                        <td data-label="Streak">{days(streak)}</td>
                        <td data-label="Best streak">{days(best)}</td>
                        <td data-label="Kept">{due ? `${kept} of ${due}, ${percent(kept / due)}` : "Nothing due"}</td>
                        <td data-label="Last 12 weeks">
                            <WeekBars weeks={weeks} />
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    );
}

/** Twelve small bars, one a week. The numbers are in the label for anyone who can't see them. */
function WeekBars({ weeks }) {
    const words = weeks.map((share) => (share === null ? "nothing due" : percent(share))).join(", ");
    return (
        <svg className="weeks" viewBox="0 0 118 26" role="img" aria-label={`Share kept each week, oldest first: ${words}`}>
            <line x1="0" x2="118" y1="25.5" y2="25.5" />
            {weeks.map((share, i) => share !== null && <rect key={i} x={i * 10} y={24 - share * 23} width="8" height={Math.max(1, share * 23 + 1)} rx="1.5" />)}
        </svg>
    );
}

/** The year chart as numbers. */
function Months({ year }) {
    const months = useMemo(() => {
        const groups = new Map();
        for (const day of year) {
            const key = day.date.slice(0, 7);
            groups.set(key, [...(groups.get(key) ?? []), day]);
        }
        return [...groups].filter(([, group]) => group.some((day) => day.due)).reverse();
    }, [year]);

    return (
        <details className="months">
            <summary>See it as numbers</summary>
            <table>
                <thead>
                    <tr>
                        <th scope="col">Month</th>
                        <th scope="col">Due</th>
                        <th scope="col">Kept</th>
                        <th scope="col">Share</th>
                    </tr>
                </thead>
                <tbody>
                    {months.map(([month, group]) => (
                        <tr key={month}>
                            <th scope="row">{formatDate(`${month}-01`, { month: "long", year: "numeric" })}</th>
                            <td>{group.reduce((sum, day) => sum + day.due, 0)}</td>
                            <td>{group.reduce((sum, day) => sum + day.kept, 0)}</td>
                            <td>{percent(shareOf(group))}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </details>
    );
}
