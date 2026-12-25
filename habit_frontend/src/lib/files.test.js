import { describe, expect, it, vi } from "vitest";
import { createDemoApi, demo } from "./demo";
import { daysAsCSV, fileName } from "./download";
import { currentGoal, goalHistory } from "./goals";
import { buildReminder } from "./reminder";
import { currentStreak } from "./streaks";
import { todayISO } from "./dates";

describe("calendar reminders", () => {
    const habit = { id: 3, name: "Read", schedule: [1, 2, 3, 4, 5, 6, 7] };

    it("repeat every day from today", () => {
        const file = buildReminder(habit, "20:30", "2026-12-25");
        expect(file).toContain("DTSTART:20261225T203000\r\n");
        expect(file).toContain("RRULE:FREQ=DAILY\r\n");
        expect(file).toContain("BEGIN:VALARM");
    });

    it("start on the first day the habit is due", () => {
        // The 25th is a Friday, so a Monday and Wednesday habit starts on the 28th
        const file = buildReminder({ ...habit, schedule: [1, 3] }, "07:05", "2026-12-25");
        expect(file).toContain("DTSTART:20261228T070500\r\n");
        expect(file).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,WE\r\n");
    });

    it("escape names and fold long lines", () => {
        const file = buildReminder({ ...habit, name: `Stretch, breathe; ${"पढ़ना ".repeat(20)}` }, "20:30", "2026-12-25");
        expect(file).toContain("SUMMARY:Stretch\\, breathe\\; ");
        const lines = file.split("\r\n");
        expect(Math.max(...lines.map((line) => new TextEncoder().encode(line).length))).toBeLessThanOrEqual(75);
        expect(file.replaceAll("\r\n ", "")).toContain("पढ़ना पढ़ना पढ़ना");
    });
});

describe("exports", () => {
    it("list days newest first and can't be mistaken for formulas", () => {
        const csv = daysAsCSV([
            { name: 'Read, "slowly"', completedDates: ["2026-12-24", "2026-12-25"] },
            { name: "=SUM(A1)", completedDates: ["2026-12-25"] },
        ]);
        expect(csv).toBe('Date,Habit\r\n2026-12-25,\'=SUM(A1)\r\n2026-12-25,"Read, ""slowly"""\r\n2026-12-24,"Read, ""slowly"""\r\n');
    });

    it("add how much was done once there's a habit that's counted", () => {
        const csv = daysAsCSV([
            { name: "Water", target: 8, unit: "glasses", completedDates: ["2026-12-24"], amounts: { "2026-12-24": 9, "2026-12-25": 3 } },
            { name: "Read", target: null, completedDates: ["2026-12-25"], amounts: {} },
        ]);
        expect(csv).toBe("Date,Habit,Kept,Amount,Unit\r\n2026-12-25,Read,Yes,,\r\n2026-12-25,Water,No,3,glasses\r\n2026-12-24,Water,Yes,9,glasses\r\n");
    });

    it("name files after habits in any alphabet", () => {
        expect(fileName("Read 20 pages!")).toBe("read-20-pages");
        expect(fileName("पढ़ना")).toMatch(/\p{L}/u);
        expect(fileName("???")).toBe("habit");
    });
});

describe("the demo", () => {
    it("looks lived in on any day of the week", async () => {
        vi.useFakeTimers();
        for (let day = 25; day <= 31; day++) {
            vi.setSystemTime(new Date(2026, 11, day, 9));
            demo.start();
            const habits = await createDemoApi().habits();
            const today = todayISO();
            expect(habits.every((habit) => !habit.completedDates.includes(today))).toBe(true);
            expect(currentStreak(habits[0], today)).toBeGreaterThanOrEqual(16);
            expect(habits.flatMap(goalHistory).filter((goal) => goal.formedOn).length).toBeGreaterThanOrEqual(4);
            // One tap away from finishing a constellation, whichever day someone visits
            expect(currentGoal(habits[2])).toMatchObject({ name: "Crux", lit: 4 });
        }
    });

    it("remembers changes until it ends", async () => {
        demo.start();
        const api = createDemoApi();
        const made = await api.createHabit({ name: "Walk", description: "", schedule: [6, 7], constellation: "Lyra", startsOn: "2026-12-01" });
        await api.keep(made.id, "2026-12-05");
        await api.keep(made.id, "2026-12-05");
        await api.updateHabit(made.id, { name: "Long walk" });
        await api.setGoal(made.id, "Orion", "2026-12-06");
        const again = (await createDemoApi().habits()).find((habit) => habit.id === made.id);
        expect(again).toMatchObject({ name: "Long walk", completedDates: ["2026-12-05"] });
        expect(again.goals.map((goal) => goal.constellation)).toEqual(["Lyra", "Orion"]);
        await api.deleteHabit(made.id);
        expect(await api.habits()).toHaveLength(6);
        demo.end();
        expect(demo.isActive()).toBe(false);
    });

    it("counts and pauses the way the server does", async () => {
        demo.start();
        const api = createDemoApi();
        const { id } = await api.createHabit({ name: "Water", description: "", schedule: [1, 2, 3, 4, 5, 6, 7], target: 8, unit: "glasses", constellation: "Lyra", startsOn: "2026-12-01" });
        const now = async () => (await api.habits()).find((habit) => habit.id === id);
        await api.keep(id, "2026-12-02", 3);
        expect(await now()).toMatchObject({ completedDates: [], amounts: { "2026-12-02": 3 } });
        await api.keep(id, "2026-12-02", 8);
        expect(await now()).toMatchObject({ completedDates: ["2026-12-02"], amounts: { "2026-12-02": 8 } });
        await api.undo(id, "2026-12-02");
        expect(await now()).toMatchObject({ completedDates: [], amounts: {} });

        const pauses = async () => (await now()).pauses.map(({ from, until }) => `${from.slice(5)} ${until?.slice(5) ?? "open"}`);
        await api.pause([id], "2026-12-10", null);
        await api.pause([id], "2026-12-15", "2026-12-20"); // the latest choice says when it ends
        expect(await pauses()).toEqual(["12-10 12-20"]);
        await api.pause([], "2026-12-05", "2026-12-06"); // none named means all of them
        expect(await pauses()).toEqual(["12-05 12-06", "12-10 12-20"]);
        await api.startAgain([id], "2026-12-12");
        expect(await pauses()).toEqual(["12-05 12-06", "12-10 12-11"]);
        demo.end();
    });
});
