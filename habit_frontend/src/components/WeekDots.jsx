import { lastDays } from "../lib/dates";
import { amountOn, isDue } from "../lib/days";
import "./WeekDots.css";

/** The last seven days, oldest first: a filled dot if kept, a small one if missed or only begun, a dash on a day off. */
export default function WeekDots({ habit, until, today }) {
    const days = lastDays(7, until);
    const kept = new Set(habit.completedDates);
    const count = days.filter((day) => kept.has(day)).length;
    return (
        <span className="week" role="img" aria-label={`Kept on ${count} of the last 7 days`}>
            {days.map((day) => {
                const state = kept.has(day) ? "kept" : amountOn(habit, day) > 0 ? "begun" : !isDue(habit, day) ? "off" : day === today ? "open" : "missed";
                return <span key={day} className={`week__day week__day--${state}`} />;
            })}
        </span>
    );
}
