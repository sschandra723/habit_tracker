import { EVERY_DAY } from "./dates";
import { serverStatus } from "./serverStatus";
import { tokens } from "./tokens";

const SLOW_AFTER_MS = 2_500; // by now the server is probably starting up rather than thinking
const ONE_TRY_MS = 100_000;
const BETWEEN_TRIES_MS = 3_000;
const GIVE_UP_WAKING_AFTER_MS = 5 * 60_000;
const SURELY_AWAKE_FOR_MS = 10 * 60_000; // a free Render server goes to sleep after 15 minutes without a request
const STARTING_UP = [502, 503, 504];

const OFFLINE = "You're offline. Check your connection and try again.";
const NO_ANSWER = "The server didn't answer. Check your connection and try again.";
const SIGNED_OUT = "You've been signed out. Sign in again to continue.";
const NOT_STARTING = "The server isn't starting at the moment. That's not something you did, so try again in a few minutes.";

export class ApiError extends Error {
    /** @param status 0 when no answer came back at all */
    constructor(message, { status = 0, fields = {} } = {}) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.fields = fields;
    }

    /** True if trying the same thing again later could work. */
    get isTemporary() {
        return this.status === 0 || this.status === 429 || this.status >= 500;
    }
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isOffline = () => navigator.onLine === false;

/** Does something that needs the server, and lets the app explain the wait if there is one. */
async function explainingWaits(work) {
    let explaining = false;
    const slow = setTimeout(() => {
        explaining = true;
        serverStatus.startWaiting();
    }, SLOW_AFTER_MS);
    try {
        return await work();
    } finally {
        clearTimeout(slow);
        if (explaining) serverStatus.stopWaiting();
    }
}

/** What a habit from before pauses and counting doesn't have. */
export const complete = (habit) => ({ target: null, unit: "", step: 1, amounts: {}, pauses: [], remindAt: null, remindZone: null, ...habit });

/** The server's shape of a habit, with nothing left undefined. */
export function toHabit(raw) {
    if (!raw.completedDates) {
        // The frontend and the server deploy separately, and the server is slower
        throw new ApiError("The server is still being updated to this version. Try again in a few minutes.", { status: 503 });
    }
    return {
        id: raw.id,
        name: raw.name,
        description: raw.description ?? "",
        schedule: raw.schedule?.length ? raw.schedule : EVERY_DAY,
        createdOn: raw.createdOn ?? null,
        goals: raw.goals ?? [],
        completedDates: raw.completedDates,
        target: raw.target ?? null,
        unit: raw.unit ?? "",
        step: raw.step ?? 1,
        amounts: raw.amounts ?? {},
        pauses: raw.pauses ?? [],
        remindAt: raw.remindAt ?? null,
        remindZone: raw.remindZone ?? null,
    };
}

export function createApi({ baseUrl, onSignedOut }) {
    let refreshing = null;
    let waking = null;
    let answeredAt = 0;

    async function isUp() {
        try {
            const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(ONE_TRY_MS) });
            await response.text(); // until it has been read, the connection stays open
            if (response.ok) answeredAt = Date.now();
            return response.ok;
        } catch {
            return false;
        }
    }

    /**
     * Resolves once the server is up. A free one sleeps when nobody uses it and takes minutes to
     * start. Meanwhile its host answers with a page that browsers won't show to another site, which
     * looks the same as no answer, so the way to find out is to keep asking something harmless.
     */
    function awake() {
        if (Date.now() - answeredAt < SURELY_AWAKE_FOR_MS) return Promise.resolve();
        waking ??= (async () => {
            const giveUpAt = Date.now() + GIVE_UP_WAKING_AFTER_MS;
            while (!(await isUp())) {
                if (isOffline()) throw new ApiError(OFFLINE);
                if (Date.now() >= giveUpAt) throw new ApiError(NOT_STARTING);
                await pause(BETWEEN_TRIES_MS);
            }
        })().finally(() => {
            waking = null;
        });
        return waking;
    }

    /** One request, with no idea about sessions. Nothing is sent until the server is there to receive it. */
    const send = (path, { method = "GET", body, token } = {}) =>
        explainingWaits(async () => {
            const headers = {};
            if (body) headers["Content-Type"] = "application/json";
            if (token) headers.Authorization = `Bearer ${token}`;

            for (let attempt = 1; ; attempt++) {
                await awake();
                let response = null;
                try {
                    response = await fetch(baseUrl + path, {
                        method,
                        headers,
                        body: body && JSON.stringify(body),
                        signal: AbortSignal.timeout(ONE_TRY_MS),
                    });
                } catch {
                    // no answer
                }
                if (response && !STARTING_UP.includes(response.status)) {
                    answeredAt = Date.now();
                    return read(response);
                }
                answeredAt = 0; // it may have gone back to sleep
                // Repeating a POST could do it twice, so only the others get a second try
                if (method === "POST" || attempt === 2 || isOffline()) {
                    if (response) return read(response);
                    throw new ApiError(isOffline() ? OFFLINE : NO_ANSWER);
                }
            }
        });

    async function read(response) {
        const text = await response.text().catch(() => {
            throw new ApiError(NO_ANSWER); // cut off halfway
        });
        let data = null;
        try {
            data = text ? JSON.parse(text) : null;
        } catch {
            // an error page from the host, not from the app
        }
        if (response.ok) return data;
        const fallback = response.status >= 500 ? "Something went wrong on the server. Try again in a moment." : "That didn't work. Try again.";
        throw new ApiError(data?.message ?? fallback, { status: response.status, fields: data?.fields });
    }

    // Waiting for a sleeping server can take minutes. By the time it answers they may have signed out,
    // or someone else in, and then the answer mustn't change anything.
    const signedOut = () => new ApiError(SIGNED_OUT, { status: 401 });

    function endSessionOf(owner) {
        if (tokens.owner() !== owner) return;
        tokens.clear();
        onSignedOut();
    }

    /** Swap the refresh token for a new pair. Requests that need it at the same moment share one swap. */
    function renew(owner) {
        refreshing ??= (async () => {
            const refreshToken = tokens.refresh();
            try {
                if (!refreshToken) throw signedOut();
                const pair = await send("/api/auth/refresh", { method: "POST", body: { refreshToken } });
                if (tokens.owner() !== owner) throw signedOut();
                tokens.save(pair);
                return pair.accessToken;
            } catch (error) {
                // Only a clear "no" ends the session. A server that is down or asleep shouldn't sign anyone out.
                if (!error.isTemporary) endSessionOf(owner);
                throw error;
            }
        })().finally(() => {
            refreshing = null;
        });
        return refreshing;
    }

    /** A request from a signed-in person. The access token lasts 15 minutes and is replaced without them noticing. */
    async function authed(path, options) {
        const owner = tokens.owner();
        const token = !tokens.access() || tokens.accessHasExpired() ? await renew(owner) : tokens.access();
        try {
            return await send(path, { ...options, token });
        } catch (error) {
            if (error.status !== 401 && error.status !== 403) throw error;
        }
        if (tokens.owner() !== owner) throw signedOut();
        const fresh = tokens.access() !== token ? tokens.access() : await renew(owner);
        try {
            return await send(path, { ...options, token: fresh });
        } catch (error) {
            if (error.status === 401) endSessionOf(owner); // a brand new token was refused, so the account is gone
            throw error;
        }
    }

    return {
        /** Start waking a sleeping server while the person is still reading. */
        wake: () => explainingWaits(awake).catch(() => {}),

        signUp: (details) => send("/api/auth/signup", { method: "POST", body: details }).then(tokens.save),
        signIn: (details) => send("/api/auth/login", { method: "POST", body: details }).then(tokens.save),

        /** What the server is set up for. */
        options: () => send("/api/auth/options"),
        forgotPassword: (email) => send("/api/auth/forgot", { method: "POST", body: { email } }),
        resetPassword: (token, password) => send("/api/auth/reset", { method: "POST", body: { token, password } }).then(tokens.save),
        async changePassword(current, password) {
            const owner = tokens.owner();
            const pair = await authed("/api/users/me/password", { method: "POST", body: { current, password } });
            if (tokens.owner() === owner) tokens.save(pair); // unless they've signed out meanwhile
        },

        me: () => authed("/api/users/me"),
        rename: (name) => authed("/api/users/me", { method: "PATCH", body: { name } }),

        habits: async () => (await authed("/api/habits")).map(toHabit),
        createHabit: ({ constellation, startsOn, ...details }) =>
            authed("/api/habits", {
                method: "POST",
                body: { ...details, targetConstellation: constellation, constellationStartDate: startsOn },
            }).then(toHabit),
        updateHabit: (id, details) => authed(`/api/habits/${id}`, { method: "PUT", body: details }).then(toHabit),
        deleteHabit: (id) => authed(`/api/habits/${id}`, { method: "DELETE" }),
        setGoal: (id, constellation, startedOn) =>
            authed(`/api/habits/${id}/constellation`, { method: "PATCH", body: { constellation, startedOn } }).then(toHabit),

        /** @param ids which habits, none for all of them  @param until null if nobody knows yet */
        pause: async (ids, from, until) => (await authed("/api/habits/pause", { method: "POST", body: { habits: ids, from, until } })).map(toHabit),
        startAgain: async (ids, today) => (await authed("/api/habits/start-again", { method: "POST", body: { habits: ids, today } })).map(toHabit),

        remind: (id, at, zone) => authed(`/api/habits/${id}/reminder`, { method: "PUT", body: { at, zone } }),
        stopReminding: (id) => authed(`/api/habits/${id}/reminder`, { method: "DELETE" }),
        reminderOptions: () => send("/api/reminders/options"),
        addDevice: (device) => authed("/api/reminders/devices", { method: "POST", body: device }),
        forgetDevice: (endpoint) => authed("/api/reminders/devices/forget", { method: "POST", body: { endpoint } }),
        testDevice: (endpoint) => authed("/api/reminders/test", { method: "POST", body: { endpoint } }),

        keep: (id, date, amount) => authed(`/api/logs/${id}/days/${date}${amount === undefined ? "" : `?amount=${amount}`}`, { method: "PUT" }),
        undo: (id, date) => authed(`/api/logs/${id}/days/${date}`, { method: "DELETE" }),
    };
}
