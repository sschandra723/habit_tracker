import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { amountOn, amountText, describePause, isKept, pauseOn } from "../lib/days";
import { currentStreak } from "../lib/streaks";
import MarkButton from "./MarkButton";
import WeekDots from "./WeekDots";
import "./HabitRow.css";

const HOVER_MS = 170; // long enough that passing over a row on the way elsewhere doesn't turn the sky

export default function HabitRow({ habit, goal, day, today, focused, onFocus, onToggle }) {
    const kept = isKept(habit, day);
    const streak = currentStreak(habit, day);
    const amount = amountOn(habit, day);
    const counted = habit.target ? amountText(habit, amount) : null;
    const pause = pauseOn(habit, day);

    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);
    const enter = (event) => {
        if (event.pointerType !== "mouse") return;
        timer.current = setTimeout(onFocus, HOVER_MS);
    };

    const about = pause
        ? `Paused ${describePause(pause, today)}`
        : goal.formedOn
          ? `${goal.name} is formed. Choose what's next`
          : `${goal.name}, ${goal.lit} of ${goal.days} stars`;

    return (
        <li
            className={`habit ${focused ? "habit--focused" : ""} ${pause ? "habit--paused" : ""}`}
            onPointerEnter={enter}
            onPointerLeave={() => clearTimeout(timer.current)}
            onFocus={onFocus}
        >
            <MarkButton
                kept={kept}
                label={`${habit.name}, ${kept ? "kept" : "not kept yet"}${counted ? `, ${counted}` : ""}`}
                share={habit.target ? amount / habit.target : null}
                count={amount}
                onToggle={(event) => onToggle(event.currentTarget)}
            />
            <Link to={`/habit/${habit.id}`} className="habit__link" viewTransition>
                <span className="habit__name">{habit.name}</span>
                <span className="habit__goal">
                    {counted && !pause && <span>{counted}. </span>}
                    <span>{about}</span>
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
