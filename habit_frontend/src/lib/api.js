import { EVERY_DAY } from "./dates";
import { serverStatus } from "./serverStatus";
import { tokens } from "./tokens";

const SLOW_AFTER_MS = 2_500; // by now the server is probably starting up rather than thinking
const GIVE_UP_AFTER_MS = 100_000; // a free Render server can take over a minute to start
const STARTING_UP = [502, 503, 504];
const RETRY_DELAY_MS = 3_000;
const RETRIES = 4;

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
    };
}

export function createApi({ baseUrl, onSignedOut }) {
    let refreshing = null;

    /** One request, with no idea about sessions. */
    async function send(path, { method = "GET", body, token } = {}) {
        const headers = {};
        if (body) headers["Content-Type"] = "application/json";
        if (token) headers.Authorization = `Bearer ${token}`;

        let countedAsSlow = false;
        const slow = setTimeout(() => {
            countedAsSlow = true;
            serverStatus.startWaiting();
        }, SLOW_AFTER_MS);

        try {
            for (let attempt = 0; ; attempt++) {
                const response = await fetch(baseUrl + path, {
                    method,
                    headers,
                    body: body && JSON.stringify(body),
                    signal: AbortSignal.timeout(GIVE_UP_AFTER_MS),
                });
                // Repeating a POST could do it twice, so only the others are retried
                if (STARTING_UP.includes(response.status) && method !== "POST" && attempt < RETRIES) {
                    await pause(RETRY_DELAY_MS);
                    continue;
                }
                return await read(response);
            }
        } catch (error) {
            if (error instanceof ApiError) throw error;
            throw new ApiError(
                navigator.onLine === false
                    ? "You're offline. Check your connection and try again."
                    : "The server didn't answer. Check your connection and try again.",
            );
        } finally {
            clearTimeout(slow);
            if (countedAsSlow) serverStatus.stopWaiting();
        }
    }

    async function read(response) {
        const text = await response.text();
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

    function endSession() {
        tokens.clear();
        onSignedOut();
    }

    /** Swap the refresh token for a new pair. Requests that need it at the same moment share one swap. */
    function renew() {
        refreshing ??= (async () => {
            const refreshToken = tokens.refresh();
            try {
                if (!refreshToken) throw new ApiError("You've been signed out. Sign in again to continue.", { status: 401 });
                tokens.save(await send("/api/auth/refresh", { method: "POST", body: { refreshToken } }));
                return tokens.access();
            } catch (error) {
                // Only a clear "no" ends the session. A server that is down or asleep shouldn't sign anyone out.
                if (!error.isTemporary) endSession();
                throw error;
            }
        })().finally(() => {
            refreshing = null;
        });
        return refreshing;
    }

    /** A request from a signed-in person. The access token lasts 15 minutes and is replaced without them noticing. */
    async function authed(path, options) {
        const token = !tokens.access() || tokens.accessHasExpired() ? await renew() : tokens.access();
        try {
            return await send(path, { ...options, token });
        } catch (error) {
            if (error.status !== 401 && error.status !== 403) throw error;
        }
        const fresh = tokens.access() !== token ? tokens.access() : await renew();
        try {
            return await send(path, { ...options, token: fresh });
        } catch (error) {
            if (error.status === 401) endSession(); // a brand new token was refused, so the account is gone
            throw error;
        }
    }

    return {
        /** Start waking a sleeping server while the person is still reading. */
        wake: () => send("/api/health").catch(() => {}),

        signUp: (details) => send("/api/auth/signup", { method: "POST", body: details }).then(tokens.save),
        signIn: (details) => send("/api/auth/login", { method: "POST", body: details }).then(tokens.save),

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

        keep: (id, date) => authed(`/api/logs/${id}/days/${date}`, { method: "PUT" }),
        undo: (id, date) => authed(`/api/logs/${id}/days/${date}`, { method: "DELETE" }),
    };
}
