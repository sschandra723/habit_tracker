import { useState } from "react";
import { formatTime } from "../lib/dates";
import { download, fileName } from "../lib/download";
import { buildReminder } from "../lib/reminder";
import { useAuth } from "../state/auth";
import { useHabits } from "../state/habits";
import { useNotifications, WHY_NOT } from "../state/notifications";
import { useToast } from "../state/toasts";
import "./Reminder.css";

/** A notification at a chosen time on the days a habit is due, or an entry in the person's own calendar. */
export default function Reminder({ habit }) {
    const { api, mode } = useAuth();
    const { remind } = useHabits();
    const { can, allowed, allow } = useNotifications();
    const toast = useToast();
    const [time, setTime] = useState(habit.remindAt ?? "20:30");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const attempt = async (work) => {
        setBusy(true);
        setError(null);
        try {
            await work();
        } catch (problem) {
            setError(problem.message);
        }
        setBusy(false);
    };

    const save = (event) => {
        event.preventDefault();
        if (!time) return;
        attempt(async () => {
            if (can === "yes" && !allowed) await allow();
            await remind(habit.id, time);
            const { onTime } = await api.reminderOptions();
            toast({ message: `You'll be reminded at ${formatTime(time)}${onTime ? "" : ", if the server is awake then. This one sleeps when nobody uses it"}.` });
        });
    };

    const on = habit.remindAt !== null;
    const possible = mode === "account" && (can === "yes" || on);

    let about = "A notification on the days it's due, also when the app is closed. If you've kept it already, you won't get one.";
    if (mode === "demo") about = "With an account, the app reminds you itself. In the demo, your calendar can.";
    else if (on) about = `You get a notification at ${formatTime(habit.remindAt)} on the days it's due, unless you've kept it already.`;
    else if (can !== "yes") about = WHY_NOT[can];

    return (
        <section className="reminder">
            <h2>Reminder</h2>
            <p className="reminder__about">{about}</p>
            <form className="reminder__form" onSubmit={save}>
                <label className="sr-only" htmlFor="reminder-time">
                    Time
                </label>
                <input id="reminder-time" className="input" type="time" required value={time} onChange={(event) => setTime(event.target.value)} />
                {possible && (!on || time !== habit.remindAt) && (
                    <button type="submit" className="button" disabled={busy}>
                        {busy ? "Saving…" : on ? "Change the time" : "Remind me"}
                    </button>
                )}
                {on && time === habit.remindAt && (
                    <button type="button" className="button" disabled={busy} onClick={() => attempt(() => remind(habit.id, null))}>
                        Turn off
                    </button>
                )}
            </form>
            {on && !allowed && (
                <p className="reminder__about">
                    {can === "yes" ? "This device doesn't show them yet. " : WHY_NOT[can]}
                    {can === "yes" && (
                        <button type="button" className="link" disabled={busy} onClick={() => attempt(allow)}>
                            Allow notifications here
                        </button>
                    )}
                </p>
            )}
            {error && (
                <p className="field__error" role="alert">
                    {error}
                </p>
            )}
            <button
                type="button"
                className="link"
                onClick={() => time && download(`${fileName(habit.name)}-reminder.ics`, buildReminder(habit, time), "text/calendar;charset=utf-8")}
            >
                {possible ? "Put it in my calendar instead" : "Put it in my calendar"}
            </button>
        </section>
    );
}
