import { useState } from "react";
import { addDays, formatDate, longDate, WEEKDAYS, weekday } from "../lib/dates";
import Icon from "./Icon";
import "./Calendar.css";

const firstOf = (iso) => `${iso.slice(0, 8)}01`;

/**
 * A month of days to mark or unmark, going back as far as someone likes and no further than today.
 * @param onToggle  (day, kept, button) => void
 */
export default function Calendar({ habit, today, onToggle }) {
    const [month, setMonth] = useState(firstOf(today));
    const kept = new Set(habit.completedDates);

    const next = firstOf(addDays(month, 32));
    const days = [];
    for (let day = month; day < next; day = addDays(day, 1)) days.push(day);
    const count = days.filter((day) => kept.has(day)).length;
    const title = formatDate(month, { month: "long", year: month.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" });

    return (
        <section className="calendar" aria-label="Days kept">
            <header>
                <h2 aria-live="polite">{title}</h2>
                <p>{count === 1 ? "1 day kept" : `${count} days kept`}</p>
                <button type="button" className="icon-button" aria-label="The month before" onClick={() => setMonth(firstOf(addDays(month, -1)))}>
                    <Icon name="back" />
                </button>
                <button type="button" className="icon-button" aria-label="The month after" disabled={next > today} onClick={() => setMonth(next)}>
                    <Icon name="forward" />
                </button>
            </header>
            <div className="calendar__grid">
                {WEEKDAYS.map(({ iso, letter }) => (
                    <span key={iso} className="calendar__weekday" aria-hidden="true">
                        {letter}
                    </span>
                ))}
                {days.map((day, i) => {
                    const isKept = kept.has(day);
                    const isDue = habit.schedule.includes(weekday(day));
                    return (
                        <button
                            key={day}
                            type="button"
                            className={`calendar__day ${isDue ? "" : "calendar__day--off"} ${day === today ? "calendar__day--today" : ""}`}
                            style={i === 0 ? { gridColumnStart: weekday(day) } : undefined}
                            aria-pressed={isKept}
                            aria-label={`${longDate(day)}${isDue ? "" : ", a day off"}`}
                            disabled={day > today}
                            onClick={(event) => onToggle(day, !isKept, event.currentTarget)}
                        >
                            {Number(day.slice(8))}
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
