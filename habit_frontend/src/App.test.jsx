// The whole app, from address bar to saved day, against a pretend server.

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import CrashGuard from "./components/CrashGuard";

const TODAY = "2026-12-25";

function pretendServer({ habits = [] } = {}) {
    const server = { habits, failing: false, refusing: false, awake: Promise.resolve(), beforeAnswering: null };
    const answer = (status, body = null) => new Response(body && JSON.stringify(body), { status });
    const makeHabit = (details, id) => ({ id, name: "", description: "", schedule: null, createdOn: TODAY, goals: [], completedDates: [], ...details });
    server.habits = habits.map((habit, i) => makeHabit(habit, i + 1));

    vi.stubGlobal("fetch", async (address, { method, headers, body }) => {
        const path = new URL(address).pathname;
        const sent = body && JSON.parse(body);
        if (path === "/api/health") {
            await server.awake;
            return answer(200, { status: "healthy" });
        }
        if (server.failing) return answer(500);
        if (path.startsWith("/api/auth/")) return answer(200, { accessToken: "access", refreshToken: "refresh" });
        if (headers.Authorization !== "Bearer access") return answer(401, { message: "Sign in first" });
        if (path === "/api/users/me") return answer(200, { id: 1, name: "Asha", email: "asha@example.com" });
        if (path === "/api/habits" && method === "GET") {
            await server.beforeAnswering;
            return answer(200, server.habits);
        }

        const [, id, date] = path.match(/^\/api\/logs\/(\d+)\/days\/(.+)$/) ?? path.match(/^\/api\/habits\/(\d+)\/constellation$/) ?? [];
        const habit = server.habits.find((h) => h.id === Number(id));
        if (!habit || server.refusing) return answer(404, { message: "Habit not found" });
        if (method === "PATCH") {
            habit.goals = [...habit.goals, sent];
            return answer(200, habit);
        }
        habit.completedDates = habit.completedDates.filter((day) => day !== date);
        if (method === "PUT") habit.completedDates.push(date);
        return answer(204, sent);
    });
    return server;
}

const open = (path) => {
    window.history.replaceState(null, "", path);
    render(<App />);
};
const signedIn = () => {
    localStorage.setItem("token", "access");
    localStorage.setItem("refreshToken", "refresh");
};
const heading = (name) => screen.findByRole("heading", { level: 1, name });
const button = (name) => screen.findByRole("button", { name });
const press = async (name) => fireEvent.click(await button(name));
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const READ = { name: "Read", goals: [{ constellation: "Aries", startedOn: TODAY }] };

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T21:00:00`) });
});

describe("getting in and out", () => {
    it("takes a new account to the starter habits", async () => {
        pretendServer();
        open("/auth?tab=signup");
        type("Your name", "Asha");
        type("Email", "asha@example.com");
        type(/^Password/, "a-good-password");
        await press("Create account");
        await heading("What would you like to keep up?");
        expect(window.location.pathname).toBe("/select-habits");
    });

    it("takes someone back to the page they asked for", async () => {
        pretendServer({ habits: [READ] });
        open("/habit/1");
        await heading("Sign in");
        type("Email", "asha@example.com");
        type(/^Password/, "a-good-password");
        await press("Sign in");
        await heading("Read");
        expect(window.location.pathname).toBe("/habit/1");
    });

    it("goes to the home page after signing out, and leaves nothing personal behind", async () => {
        pretendServer({ habits: [READ] });
        signedIn();
        open("/account");
        await press("Sign out");
        await heading("Every day you keep lights a star");
        expect(Object.keys(localStorage)).toEqual(["theme"]);
    });

    it("leaves nothing behind even if the habits arrive just after signing out", async () => {
        const server = pretendServer({ habits: [READ] });
        let arrive;
        server.beforeAnswering = new Promise((resolve) => (arrive = resolve));
        signedIn();
        open("/account");
        await press("Sign out");
        arrive();
        await heading("Every day you keep lights a star");
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(Object.keys(localStorage)).toEqual(["theme"]);
    });

    it("creates an account once a sleeping server is up, even from inside the demo", async () => {
        const server = pretendServer();
        let wakeUp;
        server.awake = new Promise((resolve) => (wakeUp = resolve));
        open("/auth?tab=signup");
        type("Your name", "Asha");
        type("Email", "asha@example.com");
        type(/^Password/, "a-good-password");
        await press("Create account");
        await button("Creating your account…");
        fireEvent.click(screen.getByRole("link", { name: "try the demo" }));
        await button("Read 20 pages, not kept yet");

        wakeUp();
        await screen.findByText("Your account is ready. This is your own sky now.");
        await screen.findByText("Nothing in your sky yet");
    });

    it("runs a demo without a server, and lets people out of it", async () => {
        vi.stubGlobal("fetch", () => Promise.reject(new TypeError("no server")));
        open("/demo");
        await press("Read 20 pages, not kept yet");
        await button("Read 20 pages, kept");
        await press("Leave the demo");
        await heading("Every day you keep lights a star");
    });
});

describe("keeping days", () => {
    it("saves a day under the date it is here", async () => {
        const server = pretendServer({ habits: [READ] });
        signedIn();
        open("/dashboard");
        await press("Read, not kept yet");
        await button("Read, kept");
        await waitFor(() => expect(server.habits[0].completedDates).toEqual([TODAY]));
    });

    it("keeps a day that couldn't be saved, and saves it once the server is back", async () => {
        const server = pretendServer({ habits: [READ] });
        signedIn();
        open("/dashboard");
        await button("Read, not kept yet");
        server.failing = true;
        await press("Read, not kept yet");
        await screen.findByText(/1 change isn't saved yet/);
        await button("Read, kept");
        expect(server.habits[0].completedDates).toEqual([]);

        server.failing = false;
        await press("Try now");
        await waitFor(() => expect(screen.queryByText(/isn't saved yet/)).toBeNull());
        expect(server.habits[0].completedDates).toEqual([TODAY]);
    });

    it("puts a day back, and says so, if the server refuses it", async () => {
        const server = pretendServer({ habits: [READ] });
        signedIn();
        open("/dashboard");
        await button("Read, not kept yet");
        server.refusing = true;
        await press("Read, not kept yet");
        await screen.findByText(/Read couldn't be marked/);
        await button("Read, not kept yet");
    });

    it("lights a star for a day from before the habit was added", async () => {
        pretendServer({ habits: [READ] });
        signedIn();
        open("/dashboard");
        await press("The day before");
        await press("Read, not kept yet");
        await press("The day after");
        await screen.findByText("Aries, 1 of 10 stars");
        await button("Read, not kept yet");
    });
});

describe("someone who used the first version", () => {
    it("keeps the constellation they chose there, with every day they've kept so far", async () => {
        const server = pretendServer({ habits: [{ name: "Read", completedDates: ["2026-12-20", "2026-12-22"] }] });
        localStorage.setItem("habit_goal_1", "Lyra"); // the first version only kept it in the browser
        signedIn();
        open("/dashboard");
        await screen.findByText("Lyra, 2 of 14 stars");
        expect(server.habits[0].goals).toEqual([{ constellation: "Lyra", startedOn: "2026-12-20" }]);
        await waitFor(() => expect(localStorage.getItem("habit_goal_1")).toBeNull());
    });

    it("gets a constellation if they never chose one", async () => {
        const server = pretendServer({ habits: [{ name: "Read", completedDates: ["2026-12-20"] }, { name: "Walk" }] });
        signedIn();
        open("/dashboard");
        await screen.findByText("Crux, 1 of 5 stars");
        await screen.findByText("Triangulum, 0 of 7 stars");
        expect(server.habits.map((habit) => habit.goals.length)).toEqual([1, 1]);
    });
});

describe("when something is wrong", () => {
    it("says the habits didn't load, and tries again", async () => {
        const server = pretendServer({ habits: [READ] });
        server.failing = true;
        signedIn();
        open("/habit/1");
        await heading("Your habits didn't load");
        server.failing = false;
        await press("Try again");
        await heading("Read");
    });

    it("says so when a habit doesn't exist", async () => {
        pretendServer({ habits: [READ] });
        signedIn();
        open("/habit/99");
        await heading("That habit isn't here");
    });

    it("explains a page that broke, instead of leaving it blank", () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const Broken = () => {
            throw new Error("broken on purpose");
        };
        render(
            <CrashGuard>
                <Broken />
            </CrashGuard>,
        );
        const page = within(screen.getByRole("main"));
        page.getByRole("heading", { name: "This page stopped working" });
        page.getByRole("button", { name: "Reload the page" });
    });
});
