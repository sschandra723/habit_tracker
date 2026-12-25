import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import Entrance from "../components/Entrance";
import Field from "../components/Field";
import ShowPassword from "../components/ShowPassword";
import { NEW_PASSWORD, newPasswordProblem } from "../lib/password";
import { useAuth } from "../state/auth";
import { useToast } from "../state/toasts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function check({ name, email, password }, joining) {
    const errors = {};
    if (joining && !name.trim()) errors.name = "Enter your name";
    if (!email.trim()) errors.email = "Enter your email";
    else if (!EMAIL.test(email.trim())) errors.email = "That email address doesn't look right";
    const problem = joining ? newPasswordProblem(password) : !password && "Enter your password";
    if (problem) errors.password = problem;
    return errors;
}

export default function Auth() {
    const [params] = useSearchParams();
    const joining = params.get("tab") === "signup";
    const { mode, signIn, signUp, serverOptions, ended } = useAuth();
    const { state } = useLocation();
    const navigate = useNavigate();
    const toast = useToast();
    // Decided before asking the server, so that being signed in has exactly one place to lead
    const [next, setNext] = useState("/dashboard");

    const [form, setForm] = useState({ name: "", email: "", password: "" });
    const [errors, setErrors] = useState({});
    const [showing, setShowing] = useState(false);
    const [busy, setBusy] = useState(false);
    const [canReset, setCanReset] = useState(false);

    // Offered only if this server has a way to send the email
    useEffect(() => {
        serverOptions().then(
            (options) => setCanReset(Boolean(options?.passwordReset)),
            () => {},
        );
    }, [serverOptions]);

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

    const field = (name) => ({ id: name, value: form[name], error: errors[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });
    const aboutOneField = errors.name || errors.email || errors.password;

    let notice;
    if (busy && joining) notice = "Keep this tab open, and your account will be created as soon as it's up. You can look around the demo meanwhile.";
    else if (busy) notice = "Keep this tab open, and you'll be signed in as soon as it's up.";

    return (
        <Entrance title={joining ? "Create your sky" : "Sign in"} notice={notice}>
            {ended === "expired" && !joining && <p className="entrance__lead">You've been signed out. Sign in again and carry on where you were.</p>}

            <form className="entrance__form" onSubmit={submit} noValidate>
                {joining && <Field label="Your name" autoComplete="name" maxLength={80} {...field("name")} />}
                <Field label="Email" type="email" autoComplete="email" inputMode="email" {...field("email")} />
                <Field label="Password" type={showing ? "text" : "password"} {...(joining ? NEW_PASSWORD : { autoComplete: "current-password", maxLength: 72 })} {...field("password")} />
                <div className="entrance__row">
                    <ShowPassword showing={showing} onChange={setShowing} />
                    {canReset && !joining && (
                        <Link to="/forgot" state={{ email: form.email.trim() }} className="link">
                            Forgot your password?
                        </Link>
                    )}
                </div>
                {errors.form && !aboutOneField && (
                    <p className="field__error" role="alert">
                        {errors.form}
                    </p>
                )}
                <button type="submit" className="button button--main" disabled={busy}>
                    {busy ? (joining ? "Creating your account…" : "Signing in…") : joining ? "Create account" : "Sign in"}
                </button>
            </form>

            <p className="entrance__other">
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
        </Entrance>
    );
}
