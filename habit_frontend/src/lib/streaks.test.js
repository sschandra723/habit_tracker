import { describe, expect, it } from "vitest";
import cases from "../../../habit_tracker/src/test/resources/streak-cases.json";
import { bestStreak, currentStreak, dueAndKept } from "./streaks";

describe("streaks, on the same cases as the server", () => {
    it.each(cases)("$name", ({ kept, schedule, today, current, best }) => {
        expect(currentStreak(kept, schedule, today)).toBe(current);
        expect(bestStreak(kept, schedule, today)).toBe(best);
    });
});

describe("dueAndKept", () => {
    const everyDay = [1, 2, 3, 4, 5, 6, 7];

    it("leaves today out until it's kept", () => {
        expect(dueAndKept(["2026-12-23", "2026-12-24"], everyDay, "2026-12-23", "2026-12-25")).toEqual({ due: 2, met: 2 });
        expect(dueAndKept(["2026-12-23", "2026-12-25"], everyDay, "2026-12-23", "2026-12-25")).toEqual({ due: 3, met: 2 });
    });

    it("ignores days off", () => {
        // Monday to Friday, kept on Monday and on Tuesday, which isn't due
        expect(dueAndKept(["2026-12-21", "2026-12-22"], [1, 3, 5], "2026-12-21", "2026-12-25")).toEqual({ due: 2, met: 1 });
    });
});
