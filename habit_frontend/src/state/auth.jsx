import { createContext, use, useCallback, useEffect, useMemo, useState } from "react";
import { accountStorage } from "../lib/accountStorage";
import { createApi } from "../lib/api";
import { createDemoApi, demo } from "../lib/demo";
import { forgetHere, stopHere } from "../lib/push";
import { tokens } from "../lib/tokens";

const API_URL = (import.meta.env.REACT_APP_API_URL ?? "http://localhost:8080").replace(/\/+$/, "");
const USER_KEY = "user";

const AuthContext = createContext(null);

const startingMode = () => (demo.isActive() ? "demo" : tokens.exist() ? "account" : "out");

/** Everything saved on this device that belongs to whoever is signed in. */
const forgetAccount = () => {
    tokens.clear();
    accountStorage.clear();
};

/**
 * mode is "out", "account" or "demo". It's decided from what's saved on the device, so the app
 * opens at once; if the server later says the session is over, mode changes to "out".
 */
export function AuthProvider({ children }) {
    const [mode, setMode] = useState(startingMode);
    const [user, setUser] = useState(() => (startingMode() === "account" ? accountStorage.getJSON(USER_KEY) : null));
    // Why nobody is signed in: "expired" if the server ended the session, "left" if they signed out
    const [ended, setEnded] = useState(null);
    const [arrivals, setArrivals] = useState(0); // goes up whenever someone signs in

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
        accountStorage.setJSON(USER_KEY, next);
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
    }, [api, arrivals, mode, remember]);

    /** From here on the device belongs to whoever the new tokens are for. */
    const enter = useCallback(async (request) => {
        await request;
        // Someone else's leftovers must never be shown or sent under this account, and their reminders stop
        if (accountStorage.getJSON(USER_KEY)?.email !== tokens.owner()) {
            stopHere();
            accountStorage.clear();
            setUser(null);
        }
        demo.end();
        setEnded(null);
        setArrivals((count) => count + 1);
        setMode("account");
    }, []);

    const value = useMemo(
        () => ({
            api,
            mode,
            user,
            ended,
            hasAccount: tokens.exist(),
            wakeServer: server.wake,
            signIn: (details) => enter(server.signIn(details)),
            signUp: (details) => enter(server.signUp(details)),
            resetPassword: (token, password) => enter(server.resetPassword(token, password)),
            forgotPassword: server.forgotPassword,
            changePassword: server.changePassword,
            serverOptions: server.options,
            signOut() {
                if (mode === "demo") {
                    demo.end();
                } else {
                    forgetHere(server);
                    forgetAccount();
                }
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
