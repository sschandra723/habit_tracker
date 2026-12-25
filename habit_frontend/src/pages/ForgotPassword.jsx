import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import Entrance from "../components/Entrance";
import Field from "../components/Field";
import { useAuth } from "../state/auth";

/** Asks for the email of the account, and has a link sent there. */
export default function ForgotPassword() {
    const { forgotPassword } = useAuth();
    const { state } = useLocation();
    const [email, setEmail] = useState(state?.email ?? "");
    const [sentTo, setSentTo] = useState(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);

    const submit = async (event) => {
        event.preventDefault();
        const address = email.trim();
        if (!address) {
            setError("Enter your email");
            event.currentTarget.elements.email.focus();
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await forgotPassword(address);
            setSentTo(address);
        } catch (problem) {
            setError(problem.message);
        }
        setBusy(false);
    };

    if (sentTo) {
        return (
            <Entrance title="Look in your email">
                <p className="entrance__lead">If {sentTo} has an account, a link to choose a new password is on its way. It works once, within an hour.</p>
                <p className="entrance__other">
                    Nothing after a few minutes? Look among your spam, or{" "}
                    <button type="button" className="link" onClick={() => setSentTo(null)}>
                        try another address
                    </button>
                    .
                </p>
            </Entrance>
        );
    }

    return (
        <Entrance title="Forgot your password?" notice={busy ? "Keep this tab open, and the link will be sent as soon as it's up." : undefined}>
            <p className="entrance__lead">Enter the email of your account, and you'll get a link to choose a new one.</p>
            <form className="entrance__form" onSubmit={submit} noValidate>
                <Field id="email" label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} error={error} />
                <button type="submit" className="button button--main" disabled={busy}>
                    {busy ? "Sending…" : "Send the link"}
                </button>
            </form>
            <p className="entrance__other">
                <Link to="/auth" className="link">
                    Back to signing in
                </Link>
            </p>
        </Entrance>
    );
}
