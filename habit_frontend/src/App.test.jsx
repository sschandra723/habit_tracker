// The whole app, from address bar to saved day, against a pretend server.

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import CrashGuard from "./components/CrashGuard";

const TODAY = "2026-12-25";

const tokenFor = (email) => `x.${btoa(JSON.stringify({ sub: email, iat: 0, exp: 900 }))}.x`;
const pairFor = (email) => ({ accessToken: tokenFor(email), refreshToken: tokenFor(email) });

function pretendServer({ habits = [], sendsMail = false } = {}) {
    const server = { habits, failing: false, refusing: false, awake: Promise.resolve(), beforeAnswering: null, asked: [] };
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
        server.asked.push({ path, ...sent });
        if (path === "/api/auth/options") return answer(200, { passwordReset: sendsMail });
        if (path === "/api/auth/forgot") return answer(202);
        if (path === "/api/auth/reset") return sent.token === "secret" ? answer(200, pairFor("asha@example.com")) : answer(400, { message: "This link has been used" });
        if (path.startsWith("/api/auth/")) return answer(200, pairFor(sent.email));
        if (!headers.Authorization) return answer(401, { message: "Sign in first" });
        const email = JSON.parse(atob(headers.Authorization.split(".")[1])).sub;
        if (path === "/api/users/me") return answer(200, { id: 1, name: "Asha", email });
        if (path === "/api/users/me/password") return sent.current === "a-good-password" ? answer(200, pairFor(email)) : answer(400, { message: "That isn't your current password." });
        if (path === "/api/habits" && method === "GET") {
            await server.beforeAnswering;
            return answer(200, server.habits);
        }

        if (path === "/api/habits/pause" || path === "/api/habits/start-again") {
            const chosen = server.habits.filter((habit) => !sent.habits.length || sent.habits.includes(habit.id));
            for (const habit of chosen) habit.pauses = sent.from ? [{ from: sent.from, until: sent.until }] : [];
            return answer(200, chosen);
        }

        const [, id, date] = path.match(/^\/api\/logs\/(\d+)\/days\/(.+)$/) ?? path.match(/^\/api\/habits\/(\d+)\/constellation$/) ?? [];
        const habit = server.habits.find((h) => h.id === Number(id));
        if (!habit || server.refusing) return answer(404, { message: "Habit not found" });
        if (method === "PATCH") {
            habit.goals = [...habit.goals, sent];
            return answer(200, habit);
        }
        const amount = new URL(address).searchParams.get("amount");
        habit.completedDates = habit.completedDates.filter((day) => day !== date);
        if (habit.target) habit.amounts = { ...habit.amounts, [date]: Number(amount) };
        if (method === "PUT" && (!habit.target || Number(amount) >= habit.target)) habit.completedDates.push(date);
        return answer(204, sent);
    });
    return server;
}

const open = (path) => {
    window.history.replaceState(null, "", path);
    render(<App />);
};
const signedIn = (email = "asha@example.com") => {
    localStorage.setItem("token", tokenFor(email));
    localStorage.setItem("refreshToken", tokenFor(email));
};
const signInAs = async (email) => {
    await heading("Sign in");
    type("Email", email);
    type(/^Password/, "a-good-password");
    await press("Sign in");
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
        await signInAs("asha@example.com");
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

    it.each([
        ["keeps an unsaved day for the person it belongs to", "asha@example.com", [TODAY]],
        ["never saves someone else's unsaved day", "ben@example.com", []],
    ])("%s", async (_, email, saved) => {
        const server = pretendServer({ habits: [READ] });
        // What's left when a session ends by itself
        localStorage.setItem("user", JSON.stringify({ name: "Asha", email: "asha@example.com" }));
        localStorage.setItem("unsavedDays", JSON.stringify([{ habitId: 1, date: TODAY, kept: true }]));
        open("/dashboard");
        await signInAs(email);
        await button(saved.length ? "Read, kept" : "Read, not kept yet");
        await waitFor(() => expect(server.habits[0].completedDates).toEqual(saved));
        await waitFor(() => expect(localStorage.getItem("unsavedDays")).toBeNull());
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

describe("the front page", () => {
    const pressAll = async (...names) => {
        for (const name of names) await press(name);
    };
    const numbers = () => screen.getByText(/in a row$/).textContent + ", " + screen.getByText(/stars in Aries$/).textContent;

    it("shows that a missed day ends the streak and puts out no star", async () => {
        pretendServer();
        open("/");
        await button("Miss day 6");
        expect(numbers()).toBe("5 days in a row, 5 of 10 stars in Aries");
        await press("Miss day 6");
        await screen.findByText("Your streak of 5 days is over, but all 5 stars are still lit.");
        expect(numbers()).toBe("0 days in a row, 5 of 10 stars in Aries");
        await press("Miss day 7");
        await screen.findByText("Missed again, and all 5 stars are still lit.");
        await press("Keep day 8");
        expect(numbers()).toBe("1 day in a row, 6 of 10 stars in Aries");
        await pressAll("Keep day 9", "Keep day 10", "Keep day 11", "Keep day 12");
        await screen.findByText("Aries is complete, even though you missed 2 days.");
        await press("Start again");
        expect(numbers()).toBe("5 days in a row, 5 of 10 stars in Aries");
    });

    it("comes to an end for someone who misses everything", async () => {
        pretendServer();
        open("/");
        await pressAll(...[6, 7, 8, 9, 10, 11, 12, 13, 14].map((day) => `Miss day ${day}`));
        await screen.findByText("You missed 9 days, and not one of your 5 stars went out.");
        expect(document.activeElement).toBe(await button("Start again"));
    });
});

describe("passwords", () => {
    it("can be forgotten: a link is sent to the address they typed", async () => {
        const server = pretendServer({ sendsMail: true });
        open("/auth");
        await heading("Sign in");
        type("Email", "asha@example.com");
        fireEvent.click(await screen.findByRole("link", { name: "Forgot your password?" }));
        await heading("Forgot your password?");
        await press("Send the link");
        await heading("Look in your email");
        expect(server.asked.at(-1)).toEqual({ path: "/api/auth/forgot", email: "asha@example.com" });
    });

    it("don't come with a promise the server can't keep", async () => {
        const server = pretendServer();
        open("/auth");
        await waitFor(() => expect(server.asked.map(({ path }) => path)).toContain("/api/auth/options"));
        await heading("Sign in");
        expect(screen.queryByRole("link", { name: "Forgot your password?" })).toBeNull();
    });

    it("can be chosen again with the link, which also signs them in", async () => {
        const server = pretendServer({ habits: [READ], sendsMail: true });
        open("/reset#secret");
        await heading("Choose a new password");
        await press("Save and sign in");
        await screen.findByText("Choose a password");
        type(/^New password/, "a-better-password");
        await press("Save and sign in");
        await button("Read, not kept yet");
        expect(server.asked).toContainEqual({ path: "/api/auth/reset", token: "secret", password: "a-better-password" });
        expect(window.location.hash).toBe("");
    });

    it("explain a link that's too old", async () => {
        pretendServer({ sendsMail: true });
        open("/reset#old");
        type(/^New password/, "a-better-password");
        await press("Save and sign in");
        await screen.findByText("This link has been used");
        screen.getByRole("link", { name: "Ask for a new one" });
    });

    it("can be changed by someone who knows the current one", async () => {
        pretendServer({ habits: [READ] });
        signedIn();
        open("/account");
        await press("Change password");
        type("Current password", "a-wrong-password");
        type(/^New password/, "a-better-password");
        await press("Save password");
        await screen.findByText("That isn't your current password.");
        type("Current password", "a-good-password");
        await press("Save password");
        await screen.findByText(/Your password was changed/);
        await button("Change password");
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

describe("habits that are counted", () => {
    const WATER = { ...READ, name: "Water", target: 3, unit: "glasses" };

    it("fill up press by press, and light the star at the end", async () => {
        const server = pretendServer({ habits: [WATER] });
        signedIn();
        open("/dashboard");
        await press("Water, not kept yet, 0 of 3 glasses");
        await press("Water, not kept yet, 1 of 3 glasses");
        await screen.findByText("Aries, 0 of 10 stars");
        await press("Water, not kept yet, 2 of 3 glasses");
        await button("Water, kept, 3 of 3 glasses");
        await screen.findByText("Aries, 1 of 10 stars");
        await waitFor(() => expect(server.habits[0]).toMatchObject({ completedDates: [TODAY], amounts: { [TODAY]: 3 } }));
        await press("Water, kept, 3 of 3 glasses"); // one too many
        await waitFor(() => expect(server.habits[0]).toMatchObject({ completedDates: [], amounts: { [TODAY]: 2 } }));
    });

    it("can be set to an exact number", async () => {
        const server = pretendServer({ habits: [WATER] });
        signedIn();
        open("/habit/1");
        await heading("Water");
        type("Done today", "12");
        fireEvent.blur(screen.getByLabelText("Done today"));
        await screen.findByText("12 of 3 glasses");
        await waitFor(() => expect(server.habits[0]).toMatchObject({ completedDates: [TODAY], amounts: { [TODAY]: 12 } }));
    });

    it("go back to what the server knows if it refuses", async () => {
        const server = pretendServer({ habits: [{ ...WATER, amounts: { [TODAY]: 1 } }] });
        signedIn();
        open("/dashboard");
        await button("Water, not kept yet, 1 of 3 glasses");
        server.refusing = true;
        await press("Water, not kept yet, 1 of 3 glasses");
        await screen.findByText(/Water couldn't be/);
        await button("Water, not kept yet, 1 of 3 glasses");
    });
});

describe("time off", () => {
    it("lets a habit rest and come back, with its streak waiting", async () => {
        const kept = ["2026-12-22", "2026-12-23", "2026-12-24"];
        const server = pretendServer({ habits: [{ ...READ, completedDates: kept }, { ...READ, name: "Walk" }] });
        signedIn();
        open("/habit/1");
        await heading("Read");
        await press("Pause");
        const dialog = within(await screen.findByRole("dialog"));
        fireEvent.click(dialog.getByLabelText("I don't know yet when it ends"));
        fireEvent.click(dialog.getByRole("button", { name: "Pause" }));
        await screen.findByText(/^Paused until you start again/);
        expect(server.habits.map((habit) => habit.pauses)).toEqual([[{ from: TODAY, until: null }], undefined]);

        await press("Change the pause");
        fireEvent.change(await screen.findByLabelText("First day"), { target: { value: "2026-12-26" } });
        fireEvent.click(screen.getByLabelText("I don't know yet when it ends"));
        fireEvent.change(screen.getByLabelText("Last day"), { target: { value: "2026-12-20" } });
        await press("Save");
        await screen.findByText("The last day can't be before the first");
        await press("Cancel");

        fireEvent.click(screen.getAllByRole("link", { name: "Today" })[0]);
        await screen.findByRole("heading", { name: "Paused" });
        await screen.findByText(/1 to keep today/);
        await press("Start again");
        await screen.findByText("Read is back.");
        await screen.findByText(/2 to keep today/);
        await screen.findByText("One streak ends at midnight.");
    });

    it("can be for everything at once", async () => {
        pretendServer({ habits: [READ, { ...READ, name: "Walk" }] });
        signedIn();
        open("/account");
        await press("Pause all habits");
        fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Pause" }));
        await screen.findByText(/^Everything is paused until/);
        await screen.findByText(/Your stars and streaks are waiting/);
        await press("Start them all again");
        await screen.findByText("They're all back.");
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
