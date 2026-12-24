import { describe, expect, it } from "vitest";
import { byWeek, byWeekday, dayByDay, hardestWeekday, shareOf } from "./insights";

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const TODAY = "2026-12-25"; // a Friday

describe("insights", () => {
    it("count what was due and kept on each day", () => {
        const read = { schedule: EVERY_DAY, createdOn: "2026-12-22", completedDates: ["2026-12-22", "2026-12-24"] };
        const gym = { schedule: [1, 3, 5], createdOn: "2026-12-01", completedDates: ["2026-12-23"] };
        expect(dayByDay([read, gym], "2026-12-21", TODAY)).toEqual([
            { date: "2026-12-21", due: 1, kept: 0 }, // Monday: gym only, reading hadn't started
            { date: "2026-12-22", due: 1, kept: 1 },
            { date: "2026-12-23", due: 2, kept: 1 },
            { date: "2026-12-24", due: 1, kept: 1 },
            { date: "2026-12-25", due: 0, kept: 0 }, // today isn't missed yet
        ]);
    });

    it("never punish an extra day", () => {
        const gym = { schedule: [1], createdOn: "2026-12-21", completedDates: ["2026-12-21", "2026-12-22"] };
        expect(shareOf(dayByDay([gym], "2026-12-21", TODAY))).toBe(1);
    });

    it("start older habits from their first day kept", () => {
        const old = { schedule: EVERY_DAY, createdOn: null, completedDates: ["2026-12-23"] };
        expect(shareOf(dayByDay([old], "2026-12-01", TODAY))).toBe(0.5);
    });

    it("say nothing rather than zero when nothing was due", () => {
        expect(shareOf(dayByDay([], "2026-12-01", TODAY))).toBeNull();
        expect(byWeekday([{ date: "2026-12-21", due: 2, kept: 1 }])).toEqual([0.5, null, null, null, null, null, null]);
    });

    it("cut days into weeks ending today", () => {
        const days = Array.from({ length: 10 }, (_, i) => ({ date: "", due: 1, kept: i < 3 ? 0 : 1 }));
        expect(byWeek(days)).toEqual([0, 1]);
    });

    it("only name a hardest weekday when it stands out", () => {
        expect(hardestWeekday([0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.5])).toEqual({ share: 0.5, iso: 7 });
        expect(hardestWeekday([0.9, 0.88, 0.9, 0.85, 0.9, 0.9, 0.84])).toBeNull();
        expect(hardestWeekday([0.9, null, null, null, null, null, 0.1])).toBeNull();
    });
});
