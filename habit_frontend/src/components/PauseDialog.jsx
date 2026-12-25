import { useState } from "react";
import { addDays, shortDate } from "../lib/dates";
import { pauseOn } from "../lib/days";
import { useHabits } from "../state/habits";
import { useToast } from "../state/toasts";
import Dialog from "./Dialog";
import "./PauseDialog.css";

/** "is paused until 3 January", for one that has begun, is still to come or is already over. */
function describe(from, last, today) {
    const until = last ? `until ${shortDate(last, today)}` : "until you start again";
    if (from > today) return `will be paused from ${shortDate(from, today)} ${until}`;
    return last && last < today ? `was paused ${until}` : `is paused ${until}`;
}

/**
 * Let a habit rest for exams, a trip or an illness, or change how long it does.
 * @param habit  the one it was opened from, or null to pause all of them
 */
export default function PauseDialog({ habit = null, onDone }) {
    const { habits, today, pause } = useHabits();
    const toast = useToast();
    const [current] = useState(() => habit && pauseOn(habit, today));
    const [from, setFrom] = useState(current?.from ?? today);
    const [until, setUntil] = useState(current?.until ?? addDays(today, 6));
    const [openEnded, setOpenEnded] = useState(Boolean(current && !current.until));
    const [all, setAll] = useState(!habit);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const confirm = async () => {
        const last = openEnded ? null : until;
        if (!from || (!openEnded && !until)) {
            setError("Choose both days");
            return;
        }
        if (last && last < from) {
            setError("The last day can't be before the first");
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await pause(all ? [] : [habit.id], from, last);
            toast({ message: `${all ? "Everything" : habit.name} ${describe(from, last, today)}.` });
            onDone();
        } catch (problem) {
            setError(problem.message);
            setBusy(false);
        }
    };

    let title = habit ? `Pause ${habit.name}?` : "Pause everything?";
    if (current) title = "Change the pause";

    return (
        <Dialog title={title} confirm={busy ? "Saving…" : current ? "Save" : "Pause"} busy={busy} error={error} onConfirm={confirm} onCancel={onDone}>
            <p>Days that are paused don't break a streak, and every star stays lit.</p>
            <div className="pause">
                <div className="field">
                    <label className="field__label" htmlFor="pause-from">
                        First day
                    </label>
                    <input id="pause-from" className="input" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
                </div>
                <div className="field">
                    <label className="field__label" htmlFor="pause-until">
                        Last day
                    </label>
                    <input id="pause-until" className="input" type="date" min={from} value={openEnded ? "" : until} disabled={openEnded} onChange={(event) => setUntil(event.target.value)} />
                </div>
                <label className="choice pause__choice">
                    <input type="checkbox" checked={openEnded} onChange={(event) => setOpenEnded(event.target.checked)} />
                    I don't know yet when it ends
                </label>
                {habit && !current && habits.length > 1 && (
                    <label className="choice pause__choice">
                        <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} />
                        Pause all my habits
                    </label>
                )}
            </div>
        </Dialog>
    );
}
