import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Entrance from "../components/Entrance";
import Field from "../components/Field";
import ShowPassword from "../components/ShowPassword";
import { NEW_PASSWORD, newPasswordProblem } from "../lib/password";
import { useAuth } from "../state/auth";
import { useToast } from "../state/toasts";

/** Where the link in the email leads. What's after the # in the address proves whose account it is. */
export default function ResetPassword() {
    const { resetPassword } = useAuth();
    const { hash } = useLocation();
    const navigate = useNavigate();
    const toast = useToast();
    const [password, setPassword] = useState("");
    const [showing, setShowing] = useState(false);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const token = hash.slice(1);

    const submit = async (event) => {
        event.preventDefault();
        const problem = newPasswordProblem(password);
        setError(problem);
        if (problem) {
            event.currentTarget.elements.password.focus();
            return;
        }
        setBusy(true);
        try {
            await resetPassword(token, password);
            toast({ message: "Your new password is saved, and you're signed in." });
            navigate("/dashboard", { replace: true });
        } catch (refusal) {
            setError(refusal.message);
            setBusy(false);
        }
    };

    if (!token) {
        return (
            <Entrance title="This link isn't complete">
                <p className="entrance__lead">Open it from the email again, or copy the whole address.</p>
                <p className="entrance__other">
                    <Link to="/forgot" className="link">
                        Ask for a new link
                    </Link>
                </p>
            </Entrance>
        );
    }

    return (
        <Entrance title="Choose a new password" notice={busy ? "Keep this tab open, and your password will be saved as soon as it's up." : undefined}>
            <form className="entrance__form" onSubmit={submit} noValidate>
                <Field
                    id="password"
                    label="New password"
                    type={showing ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    error={error}
                    {...NEW_PASSWORD}
                />
                <div className="entrance__row">
                    <ShowPassword showing={showing} onChange={setShowing} />
                </div>
                <button type="submit" className="button button--main" disabled={busy}>
                    {busy ? "Saving…" : "Save and sign in"}
                </button>
            </form>
            <p className="entrance__other">
                Link too old?{" "}
                <Link to="/forgot" className="link">
                    Ask for a new one
                </Link>
                .
            </p>
        </Entrance>
    );
}
