import { useRef, useState } from "react";
import { constellation } from "../sky/constellations";
import MiniFigure from "./MiniFigure";
import "./MissADay.css";

const SHAPE = constellation("Aries");
const START = [true, true, true, true, true]; // kept or missed, one for each day so far
const LAST_DAY = 14; // two weeks leave room for four missed days

const streakOf = (past) => past.length - 1 - past.lastIndexOf(false);
const inDays = (count) => `${count} ${count === 1 ? "day" : "days"}`;

/** What the last day did, to the streak and to the stars. */
function describe(past) {
    const kept = past.filter(Boolean).length;
    const missed = past.length - kept;
    const before = past.slice(0, -1);

    if (kept === SHAPE.days) return missed ? `${SHAPE.name} is complete, even though you missed ${inDays(missed)}.` : `${SHAPE.name} is complete, without missing a day.`;
    if (past.length === LAST_DAY) return `You missed ${inDays(missed)}, and not one of your ${kept} stars went out.`;
    if (past === START) return "Five days kept. Now miss one, and watch the stars.";
    if (past.at(-1)) return before.at(-1) ? "The next star lights up." : "A new streak starts, and the next star lights up.";
    return before.at(-1) ? `Your streak of ${inDays(streakOf(before))} is over, but all ${kept} stars are still lit.` : `Missed again, and all ${kept} stars are still lit.`;
}

/** Go through a habit day by day, and see that a missed day ends the streak but takes no star away. */
export default function MissADay() {
    const [past, setPast] = useState(START);
    const first = useRef(null);
    const kept = past.filter(Boolean).length;
    const streak = streakOf(past);
    const over = kept === SHAPE.days || past.length === LAST_DAY;
    const today = past.length + 1;

    const goOn = (keptToday) => {
        const next = [...past, keptToday];
        setPast(next);
        if (next.length === LAST_DAY) first.current.focus(); // the other button is about to go
    };

    return (
        <div className="miss">
            <div className="miss__sky">
                <ol className="miss__days">
                    {Array.from({ length: LAST_DAY }, (_, i) => {
                        const day = i + 1;
                        const state = i < past.length ? (past[i] ? "kept" : "missed") : day === today && !over ? "today" : "ahead";
                        const inStreak = i < past.length && i >= past.length - streak;
                        const ends = `${i === past.length - streak ? "miss__day--first" : ""} ${i === past.length - 1 ? "miss__day--last" : ""}`;
                        return (
                            <li key={day} className={`miss__day miss__day--${state} ${inStreak ? `miss__day--streak ${ends}` : ""}`}>
                                <span>{day}</span>
                                <span className="sr-only">, {state === "ahead" ? "still to come" : state}</span>
                            </li>
                        );
                    })}
                </ol>
                <MiniFigure name={SHAPE.name} lit={kept} />
            </div>
            <div aria-live="polite">
                <div className="miss__numbers">
                    <p>
                        <strong>{streak}</strong> {streak === 1 ? "day" : "days"} in a row
                    </p>
                    <p>
                        <strong>{kept}</strong> of {SHAPE.days} stars in {SHAPE.name}
                    </p>
                </div>
                <p className="miss__what">{describe(past)}</p>
            </div>
            <div className="miss__buttons">
                <button ref={first} type="button" className="button" onClick={() => (over ? setPast(START) : goOn(true))}>
                    {over ? "Start again" : `Keep day ${today}`}
                </button>
                {!over && (
                    <button type="button" className="button" onClick={() => goOn(false)}>
                        Miss day {today}
                    </button>
                )}
            </div>
        </div>
    );
}
