import { describe, expect, it } from "vitest";
import { afterPress, amountOn, amountText, isDue, nextPause, pauseOn, suggestStep } from "./days";

const DAY = "2026-12-25"; // a Friday
const water = { schedule: [1, 2, 3, 4, 5, 6, 7], completedDates: [], target: 8, unit: "glasses", step: 1, amounts: {}, pauses: [] };

describe("pauses", () => {
    const habit = { ...water, schedule: [1, 3, 5], pauses: [{ from: "2026-12-25", until: "2026-12-28" }, { from: "2027-01-04", until: null }] };

    it("cover their first and last day", () => {
        expect(["2026-12-24", "2026-12-25", "2026-12-28", "2026-12-29"].map((day) => Boolean(pauseOn(habit, day)))).toEqual([false, true, true, false]);
        expect(pauseOn(habit, "2030-01-01")).toBe(habit.pauses[1]);
    });

    it("make days free that would be due", () => {
        // Wednesday, Friday (paused), Monday (paused), Wednesday
        expect(["2026-12-23", "2026-12-25", "2026-12-28", "2026-12-30"].map((day) => isDue(habit, day))).toEqual([true, false, false, true]);
    });

    it("are announced ahead", () => {
        expect(nextPause(habit, "2026-12-20")).toBe(habit.pauses[0]);
        expect(nextPause(habit, "2026-12-26")).toBe(habit.pauses[1]);
        expect(nextPause(habit, "2027-01-04")).toBeNull();
    });
});

describe("counting", () => {
    it("adds a step with each press, and is done at the target", () => {
        expect(afterPress(water, DAY)).toEqual({ kept: false, amount: 1 });
        expect(afterPress({ ...water, amounts: { [DAY]: 7 } }, DAY)).toEqual({ kept: true, amount: 8 });
        expect(afterPress({ ...water, target: 50, step: 20, amounts: { [DAY]: 40 } }, DAY)).toEqual({ kept: true, amount: 50 });
    });

    it("takes one press back once it's full, even if it was more than full", () => {
        expect(afterPress({ ...water, completedDates: [DAY], amounts: { [DAY]: 8 } }, DAY)).toEqual({ kept: false, amount: 7 });
        expect(afterPress({ ...water, completedDates: [DAY], amounts: { [DAY]: 11 } }, DAY)).toEqual({ kept: false, amount: 7 });
    });

    it("leaves other habits as they were: on or off", () => {
        const read = { ...water, target: null };
        expect(afterPress(read, DAY)).toEqual({ kept: true });
        expect(afterPress({ ...read, completedDates: [DAY] }, DAY)).toEqual({ kept: false });
    });

    it("takes a day from before it was counted as a full one", () => {
        expect(amountOn({ ...water, completedDates: [DAY] }, DAY)).toBe(8);
        expect(amountOn(water, DAY)).toBe(0);
    });

    it("says how far it is", () => {
        expect(amountText(water, 3)).toBe("3 of 8 glasses");
        expect(amountText({ target: 50, unit: "" }, 20)).toBe("20 of 50");
    });

    it("suggests steps that get there in a handful of presses", () => {
        expect([2, 8, 12, 20, 30, 50, 60, 100, 2000, 10_000].map(suggestStep)).toEqual([1, 1, 1, 5, 5, 10, 10, 25, 500, 2500]);
    });
});
