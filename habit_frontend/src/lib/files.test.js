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
            expect(currentStreak(habits[0].completedDates, habits[0].schedule, today)).toBeGreaterThanOrEqual(16);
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
        expect(await api.habits()).toHaveLength(5);
        demo.end();
        expect(demo.isActive()).toBe(false);
    });
});
