import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApi } from "./api";
import { serverStatus } from "./serverStatus";
import { tokens } from "./tokens";

const reply = (status, body) => ({ status, ok: status < 300, text: async () => (body ? JSON.stringify(body) : "") });
const jwt = (lifetimeSeconds) => `x.${btoa(JSON.stringify({ iat: 1000, exp: 1000 + lifetimeSeconds }))}.x`;
const pair = (name) => ({ accessToken: `${name}-access`, refreshToken: `${name}-refresh` });

let onSignedOut;
let api;
let calls;

/** Answers each request by these rules, and records what was asked. It's awake unless told otherwise. */
function serverSays(rules, isAwake = () => true) {
    calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, { method, headers, body }) => {
        if (url.endsWith("/api/health")) {
            if (isAwake()) return reply(200, { status: "healthy" });
            throw new TypeError("Failed to fetch");
        }
        const call = { path: url.replace("http://api", ""), method, token: headers.Authorization?.slice(7), body: body && JSON.parse(body) };
        calls.push(call);
        const answer = rules(call);
        if (answer instanceof Error) throw answer;
        return answer;
    }));
}

beforeEach(() => {
    onSignedOut = vi.fn();
    api = createApi({ baseUrl: "http://api", onSignedOut });
});

describe("staying signed in", () => {
    it("replaces an expired access token and carries on", async () => {
        tokens.save(pair("old"));
        serverSays(({ path, token }) => {
            if (path === "/api/auth/refresh") return reply(200, pair("new"));
            return token === "new-access" ? reply(200, { name: "Asha" }) : reply(401, { message: "Sign in to continue." });
        });
        await expect(api.me()).resolves.toEqual({ name: "Asha" });
        expect(calls.map((c) => c.path)).toEqual(["/api/users/me", "/api/auth/refresh", "/api/users/me"]);
        expect(tokens.refresh()).toBe("new-refresh");
        expect(onSignedOut).not.toHaveBeenCalled();
    });

    it("treats a 403 the same way, which is what the previous server sends", async () => {
        tokens.save(pair("old"));
        serverSays(({ path, token }) => (path === "/api/auth/refresh" ? reply(200, pair("new")) : token === "new-access" ? reply(200, {}) : reply(403)));
        await expect(api.me()).resolves.toEqual({});
    });

    it("replaces it before asking when it knows the token is about to expire", async () => {
        const signedInAt = Date.UTC(2026, 11, 25);
        vi.useFakeTimers({ now: signedInAt });
        tokens.save({ accessToken: jwt(900), refreshToken: "old-refresh" });
        serverSays(({ path }) => (path === "/api/auth/refresh" ? reply(200, pair("new")) : reply(200, {})));
        vi.setSystemTime(signedInAt + 10 * 60_000);
        await api.me();
        expect(calls).toHaveLength(1);
        vi.setSystemTime(signedInAt + 14 * 60_000 + 45_000);
        await api.me();
        expect(calls.slice(1).map((c) => c.path)).toEqual(["/api/auth/refresh", "/api/users/me"]);
    });

    it("shares one swap between requests that need it together", async () => {
        tokens.save(pair("old"));
        serverSays(({ path, token }) => (path === "/api/auth/refresh" ? reply(200, pair("new")) : token === "new-access" ? reply(200, []) : reply(401)));
        await Promise.all([api.me(), api.habits(), api.keep(1, "2026-12-25")]);
        expect(calls.filter((c) => c.path === "/api/auth/refresh")).toHaveLength(1);
    });

    it("signs out when the refresh token is refused", async () => {
        tokens.save(pair("old"));
        serverSays(() => reply(401, { message: "You've been signed out. Sign in again to continue." }));
        await expect(api.me()).rejects.toMatchObject({ status: 401 });
        expect(onSignedOut).toHaveBeenCalledOnce();
        expect(tokens.exist()).toBe(false);
    });

    it("does not sign anyone out because the server is down", async () => {
        tokens.save(pair("old"));
        serverSays(({ path }) => (path === "/api/auth/refresh" ? new TypeError("Failed to fetch") : reply(401)));
        await expect(api.me()).rejects.toMatchObject({ status: 0, isTemporary: true });
        expect(onSignedOut).not.toHaveBeenCalled();
        expect(tokens.exist()).toBe(true);
    });
});

describe("answers that come too late", () => {
    const signedInAs = (name) => tokens.save({ accessToken: `x.${btoa(JSON.stringify({ sub: name, iat: 1000, exp: 1900 }))}.x`, refreshToken: `x.${btoa(JSON.stringify({ sub: name }))}.x` });

    it("don't sign someone back in who signed out during a renewal", async () => {
        signedInAs("asha");
        serverSays(({ path }) => {
            if (path !== "/api/auth/refresh") return reply(401);
            tokens.clear(); // they press "Sign out" just before the answer arrives
            return reply(200, pair("new"));
        });
        await expect(api.me()).rejects.toMatchObject({ status: 401 });
        expect(tokens.exist()).toBe(false);
        expect(onSignedOut).not.toHaveBeenCalled();
    });

    it("don't sign someone back in who signed out while their password was being changed", async () => {
        signedInAs("asha");
        serverSays(() => {
            tokens.clear();
            return reply(200, pair("new"));
        });
        await api.changePassword("a-good-password", "a-better-password");
        expect(tokens.exist()).toBe(false);
    });

    it("don't sign out the next person, or act in their name", async () => {
        signedInAs("asha");
        serverSays(() => {
            tokens.clear();
            signedInAs("ben");
            return reply(401);
        });
        await expect(api.createHabit({ name: "Asha's habit" })).rejects.toMatchObject({ status: 401 });
        expect(calls).toHaveLength(1);
        expect(tokens.owner()).toBe("ben");
        expect(onSignedOut).not.toHaveBeenCalled();
    });
});

describe("habits", () => {
    beforeEach(() => tokens.save(pair("ok")));

    it("from a server that knows nothing of pauses and counting are complete all the same", async () => {
        serverSays(() => reply(200, [{ id: 1, name: "Read", completedDates: [] }]));
        expect((await api.habits())[0]).toMatchObject({ target: null, unit: "", step: 1, amounts: {}, pauses: [], remindAt: null });
    });

    it("are kept with an amount only if there is one", async () => {
        serverSays(() => reply(204));
        await api.keep(1, "2026-12-25");
        await api.keep(1, "2026-12-25", 3);
        expect(calls.map((c) => c.path)).toEqual(["/api/logs/1/days/2026-12-25", "/api/logs/1/days/2026-12-25?amount=3"]);
    });
});

describe("problems", () => {
    beforeEach(() => tokens.save(pair("ok")));

    it("passes on the server's message and the fields it's about", async () => {
        serverSays(() => reply(400, { message: "Enter your name", fields: { name: "Enter your name" } }));
        await expect(api.rename("")).rejects.toMatchObject({ message: "Enter your name", fields: { name: "Enter your name" }, isTemporary: false });
    });

    it("tries again if the server was restarting, but never sends a POST twice", async () => {
        let answers = [reply(503), reply(200, {})];
        serverSays(() => answers.shift());
        await expect(api.me()).resolves.toEqual({});

        answers = [reply(503), reply(200, {})];
        calls = [];
        await expect(api.signUp({ email: "a@b.c" })).rejects.toMatchObject({ status: 503 });
        expect(calls).toHaveLength(1);
    });

    it("explains when the server is older than the app", async () => {
        serverSays(() => reply(200, [{ id: 1, name: "Read" }]));
        await expect(api.habits()).rejects.toThrow(/still being updated/);
    });
});

describe("a server that's asleep", () => {
    beforeEach(() => vi.useFakeTimers());

    it("holds on to a sign-up until the server is up, then sends it once", async () => {
        let isAwake = false;
        serverSays(() => reply(201, pair("new")), () => isAwake);
        const joining = api.signUp({ email: "a@b.c" });
        await vi.advanceTimersByTimeAsync(120_000);
        expect(calls).toHaveLength(0);
        expect(serverStatus.isSlow()).toBe(true);

        isAwake = true;
        await vi.advanceTimersByTimeAsync(5_000);
        await joining;
        expect(calls).toHaveLength(1);
        expect(serverStatus.isSlow()).toBe(false);
        expect(tokens.access()).toBe("new-access");
    });

    it("says it isn't starting after five minutes, and starts over if asked again", async () => {
        serverSays(() => reply(201, pair("new")), () => false);
        for (let i = 0; i < 2; i++) {
            const joining = expect(api.signUp({ email: "a@b.c" })).rejects.toThrow(/isn't starting/);
            await vi.advanceTimersByTimeAsync(5 * 60_000 + 10_000);
            await joining;
        }
        expect(calls).toHaveLength(0);
    });

    it("doesn't wait when it's the device that is offline", async () => {
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        serverSays(() => reply(200, {}), () => false);
        await expect(api.signIn({ email: "a@b.c" })).rejects.toThrow(/You're offline/);
    });

    it("asks only once at a time, however much is waiting", async () => {
        tokens.save(pair("ok"));
        let isAwake = false;
        serverSays(() => reply(200, []), () => isAwake);
        const all = Promise.all([api.wake(), api.me(), api.habits()]);
        await vi.advanceTimersByTimeAsync(10_000);
        expect(fetch).toHaveBeenCalledTimes(4); // now, and every three seconds
        isAwake = true;
        await vi.advanceTimersByTimeAsync(3_000);
        await all;
        expect(calls).toHaveLength(2);
    });

    it("notices when it goes back to sleep", async () => {
        tokens.save(pair("ok"));
        let isAwake = true;
        serverSays(() => (isAwake ? reply(200, {}) : new TypeError("Failed to fetch")), () => isAwake);
        await api.me();
        isAwake = false;
        const me = api.me();
        await vi.advanceTimersByTimeAsync(60_000);
        isAwake = true;
        await vi.advanceTimersByTimeAsync(5_000);
        await expect(me).resolves.toEqual({});
    });
});
