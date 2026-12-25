import { useState } from "react";
import { addDays, shortDate } from "../lib/dates";
import { useHabits } from "../state/habits";
import { useToast } from "../state/toasts";
import Dialog from "./Dialog";
import "./PauseDialog.css";

/**
 * Let a habit rest for exams, a trip or an illness.
 * @param habit   the one it was opened from, or null to pause all of them
 */
export default function PauseDialog({ habit = null, onDone }) {
    const { habits, today, pause } = useHabits();
    const toast = useToast();
    const [from, setFrom] = useState(today);
    const [until, setUntil] = useState(addDays(today, 6));
    const [openEnded, setOpenEnded] = useState(false);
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
            const what = all ? "Everything" : habit.name;
            toast({ message: last ? `${what} is paused until ${shortDate(last, today)}.` : `${what} is paused until you start again.` });
            onDone();
        } catch (problem) {
            setError(problem.message);
            setBusy(false);
        }
    };

    return (
        <Dialog title={habit ? `Pause ${habit.name}?` : "Pause everything?"} confirm={busy ? "Pausing…" : "Pause"} busy={busy} error={error} onConfirm={confirm} onCancel={onDone}>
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
                {habit && habits.length > 1 && (
                    <label className="choice pause__choice">
                        <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} />
                        Pause all my habits
                    </label>
                )}
            </div>
        </Dialog>
    );
}
