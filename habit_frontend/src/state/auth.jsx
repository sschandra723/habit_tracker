import { createContext, use, useCallback, useEffect, useMemo, useState } from "react";
import { createApi } from "../lib/api";
import { createDemoApi, demo } from "../lib/demo";
import { local } from "../lib/storage";
import { tokens } from "../lib/tokens";

const API_URL = (import.meta.env.REACT_APP_API_URL ?? "http://localhost:8080").replace(/\/+$/, "");
const USER_KEY = "user";

const AuthContext = createContext(null);

const startingMode = () => (demo.isActive() ? "demo" : tokens.exist() ? "account" : "out");

/** Everything saved on this device that belongs to whoever is signed in. */
const forgetAccount = () => {
    tokens.clear();
    [USER_KEY, "habits", "unsavedDays"].forEach(local.remove);
};

/**
 * mode is "out", "account" or "demo". It's decided from what's saved on the device, so the app
 * opens at once; if the server later says the session is over, mode changes to "out".
 */
export function AuthProvider({ children }) {
    const [mode, setMode] = useState(startingMode);
    const [user, setUser] = useState(() => (startingMode() === "account" ? local.getJSON(USER_KEY) : null));
    // Why nobody is signed in: "expired" if the server ended the session, "left" if they signed out
    const [ended, setEnded] = useState(null);

    const server = useMemo(
        () =>
            createApi({
                baseUrl: API_URL,
                onSignedOut() {
                    // Unsaved days stay on the device, and are sent once the same person signs in again
                    setEnded("expired");
                    setMode("out");
                },
            }),
        [],
    );
    const demoApi = useMemo(() => createDemoApi(), []);
    const api = mode === "demo" ? demoApi : server;

    const remember = useCallback((next) => {
        setUser(next);
        local.setJSON(USER_KEY, next);
    }, []);

    useEffect(() => {
        if (mode === "out") return undefined;
        let current = true;
        api.me()
            .then((me) => current && (mode === "demo" ? setUser(me) : remember(me)))
            .catch(() => {}); // the name can wait; loading the habits reports any real problem
        return () => {
            current = false;
        };
    }, [api, mode, remember]);

    const enter = useCallback(
        async (request, email) => {
            await request;
            // Someone else's leftovers must never be shown or sent under this account
            if (local.getJSON(USER_KEY)?.email?.toLowerCase() !== email.toLowerCase()) {
                [USER_KEY, "habits", "unsavedDays"].forEach(local.remove);
                setUser(null);
            }
            demo.end();
            setEnded(null);
            setMode("account");
        },
        [],
    );

    const value = useMemo(
        () => ({
            api,
            mode,
            user,
            ended,
            hasAccount: tokens.exist(),
            wakeServer: server.wake,
            signIn: (details) => enter(server.signIn(details), details.email),
            signUp: (details) => enter(server.signUp(details), details.email),
            signOut() {
                if (mode === "demo") demo.end();
                else forgetAccount();
                setUser(null);
                setEnded("left");
                // Leaving the demo goes back to the account, if there is one
                setMode(tokens.exist() ? "account" : "out");
            },
            startDemo() {
                demo.start();
                setMode("demo");
            },
            async rename(name) {
                const next = await api.rename(name);
                if (mode === "demo") setUser(next);
                else remember(next);
            },
        }),
        [api, mode, user, ended, server, enter, remember],
    );

    return <AuthContext value={value}>{children}</AuthContext>;
}

export const useAuth = () => use(AuthContext);
