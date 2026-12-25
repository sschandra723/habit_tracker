import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Dialog from "../components/Dialog";
import Field from "../components/Field";
import PauseDialog from "../components/PauseDialog";
import ShowPassword from "../components/ShowPassword";
import SkyWindow from "../components/SkyWindow";
import { spreadFrom } from "../components/ThemeSwitch";
import { useTitle } from "../lib/arrival";
import { pauseOn } from "../lib/days";
import { daysAsCSV, download } from "../lib/download";
import { NEW_PASSWORD, newPasswordProblem } from "../lib/password";
import { useAuth } from "../state/auth";
import { useHabits } from "../state/habits";
import { useNotifications, WHY_NOT } from "../state/notifications";
import { useStartAgain } from "../state/starting";
import { useTheme } from "../state/theme";
import { useToast } from "../state/toasts";
import "./Account.css";

const LYRA = { name: "Lyra", room: 3.2 };

export default function Account() {
    const { mode, user } = useAuth();
    const { habits, sky } = useHabits();
    useTitle("Account");

    return (
        <div className="split">
            <SkyWindow className="split__sky" look={LYRA} lit={Object.fromEntries(Object.values(sky).map((entry) => [entry.name, entry.lit]))} />
            <main id="page" className="split__page account">
                <h1>Account</h1>
                {mode === "account" && <p className="account__email">{user?.email}</p>}
                {user && <Name key={user.name} current={user.name ?? ""} />}
                {habits.length > 0 && <TimeOff />}
                {mode === "account" && <Reminders />}
                <Appearance />
                {mode === "account" && <Password />}
                <Data />
                <Leaving />
            </main>
        </div>
    );
}

function Name({ current }) {
    const { rename } = useAuth();
    const toast = useToast();
    const [name, setName] = useState(current);
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        if (!name.trim()) {
            setError("Enter your name");
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await rename(name.trim());
            toast({ message: "Your name was changed." });
        } catch (problem) {
            setError(problem.message);
        }
        setSaving(false);
    };

    return (
        <form className="account__form" onSubmit={submit}>
            <Field id="name" label="Name" maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} error={error} />
            <button type="submit" className="button" disabled={saving || name.trim() === current}>
                {saving ? "Saving…" : "Save name"}
            </button>
        </form>
    );
}

function TimeOff() {
    const { habits, today } = useHabits();
    const startAgain = useStartAgain();
    const [pausing, setPausing] = useState(false);
    const paused = habits.filter((habit) => pauseOn(habit, today));
    const all = paused.length === habits.length;

    return (
        <section>
            <h2>Time off</h2>
            <p className="account__soft">
                {all ? "Everything is paused. Your stars and streaks are waiting." : "For exams, a trip or a cold. Nothing is due while you're away, and your streaks wait for you."}
            </p>
            <div className="account__row">
                {!all && (
                    <button type="button" className="button" onClick={() => setPausing(true)}>
                        Pause all habits
                    </button>
                )}
                {paused.length > 0 && (
                    <button type="button" className="button" onClick={() => startAgain(paused)}>
                        {paused.length === 1 ? `Start ${paused[0].name} again` : "Start them all again"}
                    </button>
                )}
            </div>
            {pausing && <PauseDialog onDone={() => setPausing(false)} />}
        </section>
    );
}

function Reminders() {
    const { can, allowed, allow, stop } = useNotifications();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const start = async () => {
        setBusy(true);
        setError(null);
        try {
            await allow();
        } catch (problem) {
            setError(problem.message);
        }
        setBusy(false);
    };

    let about = "Pick a time on a habit's own page. Reminders show up on every device where you've allowed them.";
    if (allowed) about = "This device shows your reminders. You pick the times on each habit's own page.";
    else if (can !== "yes") about = WHY_NOT[can];

    return (
        <section>
            <h2>Reminders on this device</h2>
            <p className="account__soft">{about}</p>
            {can === "yes" && (
                <div className="account__row">
                    <button type="button" className="button" disabled={busy} onClick={allowed ? stop : start}>
                        {allowed ? "Stop them here" : busy ? "Setting up…" : "Allow them here"}
                    </button>
                </div>
            )}
            {error && (
                <p className="field__error" role="alert">
                    {error}
                </p>
            )}
        </section>
    );
}

const THEMES = [
    { value: "night", label: "Night", about: "Easy on the eyes, with every star in view" },
    { value: "day", label: "Day", about: "A daytime sky that changes with the hour" },
    { value: "auto", label: "Follow the clock", about: "Day from 7 am to 6 pm" },
];

function Appearance() {
    const { choice, setChoice } = useTheme();
    return (
        <fieldset className="account__themes">
            <legend>
                <h2>Appearance</h2>
            </legend>
            {THEMES.map(({ value, label, about }) => (
                <label key={value}>
                    <input type="radio" name="theme" checked={choice === value} onChange={(event) => spreadFrom(event.currentTarget, () => setChoice(value))} />
                    <span>
                        <strong>{label}</strong>
                        {about}
                    </span>
                </label>
            ))}
        </fieldset>
    );
}

function Password() {
    const { changePassword } = useAuth();
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [current, setCurrent] = useState("");
    const [next, setNext] = useState("");
    const [showing, setShowing] = useState(false);
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const type = showing ? "text" : "password";

    const close = () => {
        setOpen(false);
        setCurrent("");
        setNext("");
        setErrors({});
    };

    const submit = async (event) => {
        event.preventDefault();
        const found = { current: current ? undefined : "Enter your current password", next: newPasswordProblem(next) };
        setErrors(found);
        const wrong = Object.keys(found).find((field) => found[field]);
        if (wrong) {
            event.currentTarget.elements[wrong].focus();
            return;
        }
        setSaving(true);
        try {
            await changePassword(current, next);
            toast({ message: "Your password was changed. Any other device will ask you to sign in again." });
            close();
        } catch (problem) {
            setErrors({ [problem.fields?.password ? "next" : "current"]: problem.message });
        }
        setSaving(false);
    };

    return (
        <section>
            <h2>Password</h2>
            {open ? (
                <form className="account__form" onSubmit={submit} noValidate>
                    <Field id="current" label="Current password" type={type} autoComplete="current-password" autoFocus maxLength={72} value={current} onChange={(event) => setCurrent(event.target.value)} error={errors.current} />
                    <Field id="next" label="New password" type={type} value={next} onChange={(event) => setNext(event.target.value)} error={errors.next} {...NEW_PASSWORD} />
                    <ShowPassword showing={showing} onChange={setShowing} label="Show passwords" />
                    <div className="account__row">
                        <button type="submit" className="button" disabled={saving}>
                            {saving ? "Saving…" : "Save password"}
                        </button>
                        <button type="button" className="button" disabled={saving} onClick={close}>
                            Cancel
                        </button>
                    </div>
                </form>
            ) : (
                <div className="account__row">
                    <button type="button" className="button" onClick={() => setOpen(true)}>
                        Change password
                    </button>
                </div>
            )}
        </section>
    );
}

function Data() {
    const { habits, today } = useHabits();
    return (
        <section>
            <h2>Your data</h2>
            <p className="account__soft">Every day you've kept, to open in a spreadsheet or keep as a backup.</p>
            <div className="account__row">
                <button type="button" className="button" disabled={!habits.length} onClick={() => download(`habits-${today}.csv`, `\ufeff${daysAsCSV(habits)}`, "text/csv;charset=utf-8")}>
                    Download as a spreadsheet
                </button>
                <button type="button" className="button" disabled={!habits.length} onClick={() => download(`habits-${today}.json`, JSON.stringify({ exportedOn: today, habits }, null, 2), "application/json")}>
                    Download everything
                </button>
            </div>
        </section>
    );
}

function Leaving() {
    const { mode, signOut } = useAuth();
    const { unsaved } = useHabits();
    const navigate = useNavigate();
    const [asking, setAsking] = useState(false);

    const leave = () => {
        signOut();
        navigate("/", { replace: true });
    };

    return (
        <section>
            <button type="button" className="button" onClick={() => (unsaved.count ? setAsking(true) : leave())}>
                {mode === "demo" ? "Leave the demo" : "Sign out"}
            </button>
            {asking && (
                <Dialog title="Sign out now?" confirm="Sign out anyway" cancel="Stay signed in" danger onConfirm={leave} onCancel={() => setAsking(false)}>
                    <p>
                        {unsaved.count === 1 ? "One change hasn't" : `${unsaved.count} changes haven't`} reached the server yet and would be lost. Wait a moment and try again to keep{" "}
                        {unsaved.count === 1 ? "it" : "them"}.
                    </p>
                </Dialog>
            )}
        </section>
    );
}
