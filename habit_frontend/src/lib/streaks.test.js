import { describe, expect, it } from "vitest";
import cases from "../../../habit_tracker/src/test/resources/streak-cases.json";
import { bestStreak, currentStreak, dueAndKept } from "./streaks";

describe("streaks, on the same cases as the server", () => {
    it.each(cases)("$name", ({ kept, schedule, pauses, today, current, best }) => {
        const habit = { completedDates: kept, schedule, pauses };
        expect(currentStreak(habit, today)).toBe(current);
        expect(bestStreak(habit, today)).toBe(best);
    });
});

describe("dueAndKept", () => {
    const habit = { schedule: [1, 2, 3, 4, 5, 6, 7] };

    it("leaves today out until it's kept", () => {
        expect(dueAndKept({ ...habit, completedDates: ["2026-12-23", "2026-12-24"] }, "2026-12-23", "2026-12-25")).toEqual({ due: 2, met: 2 });
        expect(dueAndKept({ ...habit, completedDates: ["2026-12-23", "2026-12-25"] }, "2026-12-23", "2026-12-25")).toEqual({ due: 3, met: 2 });
    });

    it("ignores days off", () => {
        // Monday to Friday, kept on Monday and on Tuesday, which isn't due
        expect(dueAndKept({ schedule: [1, 3, 5], completedDates: ["2026-12-21", "2026-12-22"] }, "2026-12-21", "2026-12-25")).toEqual({ due: 2, met: 1 });
    });

    it("ignores paused days", () => {
        const paused = { ...habit, completedDates: ["2026-12-20"], pauses: [{ from: "2026-12-21", until: "2026-12-23" }] };
        expect(dueAndKept(paused, "2026-12-20", "2026-12-25")).toEqual({ due: 2, met: 1 });
    });
});
