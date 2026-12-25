import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Dialog from "../components/Dialog";
import SkyWindow from "../components/SkyWindow";
import { spreadFrom } from "../components/ThemeSwitch";
import { useTitle } from "../lib/arrival";
import { daysAsCSV, download } from "../lib/download";
import { useAuth } from "../state/auth";
import { useHabits } from "../state/habits";
import { useTheme } from "../state/theme";
import { useToast } from "../state/toasts";
import "./Account.css";

const LYRA = { name: "Lyra", room: 3.2 };

const THEMES = [
    { value: "night", label: "Night", about: "The sky itself" },
    { value: "day", label: "Day", about: "Black stars on a pale plate, the way astronomers studied photographs" },
    { value: "auto", label: "Follow the clock", about: "Day from 7 am to 6 pm" },
];

export default function Account() {
    const { mode, user, signOut } = useAuth();
    const { habits, sky, today, unsaved } = useHabits();
    const { choice, setChoice } = useTheme();
    const navigate = useNavigate();
    const [asking, setAsking] = useState(false);
    useTitle("Account");

    const leave = () => {
        signOut();
        navigate("/", { replace: true });
    };

    return (
        <div className="split">
            <SkyWindow className="split__sky" look={LYRA} lit={Object.fromEntries(Object.values(sky).map((entry) => [entry.name, entry.lit]))} />
            <main id="page" className="split__page account">
                <h1>Account</h1>
                {mode === "account" && <p className="account__email">{user?.email}</p>}

                {user && <Name key={user.name} current={user.name ?? ""} />}

                <fieldset className="account__themes">
                    <legend>
                        <h2>Appearance</h2>
                    </legend>
                    {THEMES.map(({ value, label, about }) => (
                        <label key={value}>
                            <input
                                type="radio"
                                name="theme"
                                checked={choice === value}
                                onChange={(event) => spreadFrom(event.currentTarget, () => setChoice(value))}
                            />
                            <span>
                                <strong>{label}</strong>
                                {about}
                            </span>
                        </label>
                    ))}
                </fieldset>

                <section>
                    <h2>Your data</h2>
                    <p className="account__soft">Every day you've kept, to open in a spreadsheet or keep as a backup.</p>
                    <div className="account__row">
                        <button type="button" className="button" disabled={!habits.length} onClick={() => download(`habits-${today}.csv`, `\ufeff${daysAsCSV(habits)}`, "text/csv;charset=utf-8")}>
                            Download as a spreadsheet
                        </button>
                        <button
                            type="button"
                            className="button"
                            disabled={!habits.length}
                            onClick={() => download(`habits-${today}.json`, JSON.stringify({ exportedOn: today, habits }, null, 2), "application/json")}
                        >
                            Download everything
                        </button>
                    </div>
                </section>

                <section>
                    <button type="button" className="button" onClick={() => (unsaved.count ? setAsking(true) : leave())}>
                        {mode === "demo" ? "Leave the demo" : "Sign out"}
                    </button>
                </section>

                {asking && (
                    <Dialog title="Sign out now?" confirm="Sign out anyway" cancel="Stay signed in" danger onConfirm={leave} onCancel={() => setAsking(false)}>
                        <p>
                            {unsaved.count === 1 ? "One change hasn't" : `${unsaved.count} changes haven't`} reached the server yet and would be lost. Wait a moment and try again to
                            keep {unsaved.count === 1 ? "it" : "them"}.
                        </p>
                    </Dialog>
                )}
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
        <form className="account__name" onSubmit={submit}>
            <div className="field">
                <label className="field__label" htmlFor="name">
                    Name
                </label>
                <input
                    id="name"
                    className="input"
                    value={name}
                    maxLength={80}
                    autoComplete="name"
                    onChange={(event) => setName(event.target.value)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "name-error" : undefined}
                />
                {error && (
                    <p id="name-error" className="field__error" role="alert">
                        {error}
                    </p>
                )}
            </div>
            <button type="submit" className="button" disabled={saving || name.trim() === current}>
                {saving ? "Saving…" : "Save name"}
            </button>
        </form>
    );
}
