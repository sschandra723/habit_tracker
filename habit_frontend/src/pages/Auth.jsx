import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Brand from "../components/Brand";
import ServerNotice from "../components/ServerNotice";
import SkyWindow from "../components/SkyWindow";
import { useTitle } from "../lib/arrival";
import { overheadRA } from "../sky/geometry";
import { useAuth } from "../state/auth";
import { useToast } from "../state/toasts";
import "./Auth.css";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function check({ name, email, password }, joining) {
    const errors = {};
    if (joining && !name.trim()) errors.name = "Enter your name";
    if (!email.trim()) errors.email = "Enter your email";
    else if (!EMAIL.test(email.trim())) errors.email = "That email address doesn't look right";
    if (!password) errors.password = joining ? "Choose a password" : "Enter your password";
    else if (joining && password.length < 8) errors.password = "Use at least 8 characters";
    return errors;
}

export default function Auth() {
    const [params] = useSearchParams();
    const joining = params.get("tab") === "signup";
    useTitle(joining ? "Create your sky" : "Sign in");
    const { mode, signIn, signUp, wakeServer, ended } = useAuth();
    const { state } = useLocation();
    const navigate = useNavigate();
    const toast = useToast();
    // Decided before asking the server, so that being signed in has exactly one place to lead
    const [next, setNext] = useState("/dashboard");

    const [form, setForm] = useState({ name: "", email: "", password: "" });
    const [errors, setErrors] = useState({});
    const [showing, setShowing] = useState(false);
    const [busy, setBusy] = useState(false);
    const overhead = useMemo(() => ({ ra: overheadRA(), dec: 25, fov: 95 }), []);

    useEffect(() => {
        wakeServer();
    }, [wakeServer]);

    // They may look around the demo while a sleeping server wakes up, and hear there how it went
    const stillHere = useRef(true);
    useEffect(() => {
        stillHere.current = true;
        return () => {
            stillHere.current = false;
        };
    }, []);

    const submit = async (event) => {
        event.preventDefault();
        const found = check(form, joining);
        setErrors(found);
        const first = Object.keys(found)[0];
        if (first) {
            event.currentTarget.elements[first].focus();
            return;
        }
        setBusy(true);
        setNext(joining ? "/select-habits" : (state?.from ?? "/dashboard"));
        const email = form.email.trim();
        try {
            if (joining) await signUp({ name: form.name.trim(), email, password: form.password });
            else await signIn({ email, password: form.password });
            if (stillHere.current) return;
            navigate("/dashboard");
            toast({ message: joining ? "Your account is ready. This is your own sky now." : "You're signed in. This is your own sky now." });
        } catch (error) {
            if (!stillHere.current) {
                toast({ tone: "error", message: `${joining ? "Your account couldn't be created." : "You couldn't be signed in."} ${error.message}` });
                return;
            }
            setErrors({ ...error.fields, form: error.message });
            setBusy(false);
        }
    };

    if (mode === "account") return <Navigate to={next} replace />;

    const field = (name, label, { hint, ...props }) => (
        <div className="field">
            <label className="field__label" htmlFor={name}>
                {label}
                {hint && <span className="auth__hint">{hint}</span>}
            </label>
            <input
                id={name}
                name={name}
                className="input"
                value={form[name]}
                onChange={(event) => setForm({ ...form, [name]: event.target.value })}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
                {...props}
            />
            {errors[name] && (
                <p id={`${name}-error`} className="field__error">
                    {errors[name]}
                </p>
            )}
        </div>
    );

    const aboutOneField = errors.name || errors.email || errors.password;

    return (
        <div className="split">
            <SkyWindow className="split__sky" look={overhead} lit={{}} names />
            <main id="page" className="split__page auth">
                <Link to="/" className="auth__brand" aria-label="HabitTracker, home">
                    <Brand />
                </Link>
                <ServerNotice>
                    {!busy
                        ? "You can fill this in while it does."
                        : joining
                          ? "Keep this tab open, and your account will be created as soon as it's up. You can look around the demo meanwhile."
                          : "Keep this tab open, and you'll be signed in as soon as it's up."}
                </ServerNotice>
                <h1>{joining ? "Create your sky" : "Sign in"}</h1>
                {ended === "expired" && !joining && <p className="auth__lead">You've been signed out. Sign in again and carry on where you were.</p>}

                <form className="auth__form" onSubmit={submit} noValidate>
                    {joining && field("name", "Your name", { autoComplete: "name", maxLength: 80 })}
                    {field("email", "Email", { type: "email", autoComplete: "email", inputMode: "email" })}
                    {field("password", "Password", {
                        type: showing ? "text" : "password",
                        autoComplete: joining ? "new-password" : "current-password",
                        maxLength: 72,
                        hint: joining && "At least 8 characters",
                    })}
                    <label className="auth__show">
                        <input type="checkbox" checked={showing} onChange={(event) => setShowing(event.target.checked)} />
                        Show password
                    </label>
                    {errors.form && !aboutOneField && (
                        <p className="field__error" role="alert">
                            {errors.form}
                        </p>
                    )}
                    <button type="submit" className="button button--main" disabled={busy}>
                        {busy ? (joining ? "Creating your account…" : "Signing in…") : joining ? "Create account" : "Sign in"}
                    </button>
                </form>

                <p className="auth__other">
                    {joining ? "Already have an account? " : "New here? "}
                    <Link to={joining ? "/auth" : "/auth?tab=signup"} replace state={state} className="link" onClick={() => setErrors({})}>
                        {joining ? "Sign in" : "Create an account"}
                    </Link>
                    {", or "}
                    <Link to="/demo" className="link">
                        try the demo
                    </Link>
                    .
                </p>
            </main>
        </div>
    );
}
