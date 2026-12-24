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

/** Answers each request with the first rule that matches, and records what was asked. */
function serverSays(rules) {
    calls = [];
    vi.stubGlobal("fetch", vi.fn(async (url, { method, headers, body }) => {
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

describe("problems", () => {
    beforeEach(() => tokens.save(pair("ok")));

    it("passes on the server's message and the fields it's about", async () => {
        serverSays(() => reply(400, { message: "Enter your name", fields: { name: "Enter your name" } }));
        await expect(api.rename("")).rejects.toMatchObject({ message: "Enter your name", fields: { name: "Enter your name" }, isTemporary: false });
    });

    it("waits for a server that is starting up, but never sends a POST twice", async () => {
        vi.useFakeTimers();
        let ready = false;
        serverSays(() => (ready ? reply(200, {}) : reply(503)));
        const me = api.me();
        await vi.advanceTimersByTimeAsync(3_000);
        ready = true;
        await vi.advanceTimersByTimeAsync(3_000);
        await expect(me).resolves.toEqual({});

        ready = false;
        calls = [];
        await expect(api.signUp({ email: "a@b.c" })).rejects.toMatchObject({ status: 503 });
        expect(calls).toHaveLength(1);
    });

    it("says so when the server is slow, and stops saying so afterwards", async () => {
        vi.useFakeTimers();
        let answer;
        vi.stubGlobal("fetch", () => new Promise((resolve) => (answer = resolve)));
        const me = api.me();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(serverStatus.isSlow()).toBe(false);
        await vi.advanceTimersByTimeAsync(2_000);
        expect(serverStatus.isSlow()).toBe(true);
        answer(reply(200, {}));
        await me;
        expect(serverStatus.isSlow()).toBe(false);
    });

    it("explains when the server is older than the app", async () => {
        serverSays(() => reply(200, [{ id: 1, name: "Read" }]));
        await expect(api.habits()).rejects.toThrow(/still being updated/);
    });
});
