import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { currentStreak } from "../lib/streaks";
import MarkButton from "./MarkButton";
import WeekDots from "./WeekDots";
import "./HabitRow.css";

const HOVER_MS = 170; // long enough that passing over a row on the way elsewhere doesn't turn the sky

export default function HabitRow({ habit, goal, day, today, focused, onFocus, onToggle }) {
    const kept = habit.completedDates.includes(day);
    const streak = currentStreak(habit.completedDates, habit.schedule, day);

    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);
    const enter = (event) => {
        if (event.pointerType !== "mouse") return;
        timer.current = setTimeout(onFocus, HOVER_MS);
    };

    return (
        <li
            className={`habit ${focused ? "habit--focused" : ""}`}
            onPointerEnter={enter}
            onPointerLeave={() => clearTimeout(timer.current)}
            onFocus={onFocus}
        >
            <MarkButton kept={kept} label={`${habit.name}, ${kept ? "kept" : "not kept yet"}`} onToggle={(event) => onToggle(event.currentTarget)} />
            <Link to={`/habit/${habit.id}`} className="habit__link" viewTransition>
                <span className="habit__name">{habit.name}</span>
                <span className="habit__goal">
                    {goal.formedOn ? `${goal.name} is formed. Choose what's next` : `${goal.name}, ${goal.lit} of ${goal.days} stars`}
                </span>
            </Link>
            <span className="habit__past">
                <span className="habit__streak">
                    <strong>{streak}</strong> {streak === 1 ? "day" : "days"}
                    <span className="sr-only"> in a row</span>
                </span>
                <WeekDots habit={habit} until={day} today={today} />
            </span>
        </li>
    );
}
