import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { currentGoal, goalHistory, nextGoalStart, skyOf, suggestConstellation } from "./goals";

const START = "2026-12-01";
const run = (from, count) => Array.from({ length: count }, (_, i) => addDays(from, i));
const habit = (goals, completedDates) => ({
    id: 1,
    schedule: [1, 2, 3, 4, 5, 6, 7],
    goals: goals.map(([constellation, startedOn]) => ({ constellation, startedOn })),
    completedDates,
});

describe("lighting stars", () => {
    it("lights one star for each day kept", () => {
        expect(currentGoal(habit([["Crux", START]], run(START, 3)))).toMatchObject({ name: "Crux", lit: 3, days: 5, formedOn: null });
    });

    it("keeps stars lit when a day is missed", () => {
        const kept = [...run("2026-12-01", 2), ...run("2026-12-05", 1)];
        expect(currentGoal(habit([["Crux", START]], kept)).lit).toBe(3);
    });

    it("knows the day a constellation was formed", () => {
        expect(currentGoal(habit([["Crux", START]], run(START, 7)))).toMatchObject({ lit: 5, formedOn: "2026-12-05" });
    });

    it("counts each day towards the goal of that day", () => {
        const history = goalHistory(habit([["Crux", START], ["Aries", "2026-12-06"]], run(START, 9)));
        expect(history.map(({ name, lit, formedOn }) => [name, lit, formedOn])).toEqual([
            ["Crux", 5, "2026-12-05"],
            ["Aries", 4, null],
        ]);
    });

    it("counts days filled in from before the first goal", () => {
        expect(currentGoal(habit([["Crux", "2026-12-03"]], run("2026-12-01", 3)))).toMatchObject({ lit: 3 });
        const history = goalHistory(habit([["Crux", "2026-12-03"], ["Aries", "2026-12-06"]], run("2026-12-01", 7)));
        expect(history.map(({ name, lit }) => [name, lit])).toEqual([["Crux", 5], ["Aries", 2]]);
    });

    it("carries on where it stopped when an unfinished constellation is chosen again", () => {
        const kept = [...run("2026-12-01", 2), ...run("2026-12-03", 1), ...run("2026-12-04", 1)];
        const history = goalHistory(habit([["Crux", "2026-12-01"], ["Lyra", "2026-12-03"], ["Crux", "2026-12-04"]], kept));
        expect(history.map(({ name, lit }) => [name, lit])).toEqual([["Lyra", 1], ["Crux", 3]]);
    });

    it("skips a constellation this version doesn't know", () => {
        expect(goalHistory(habit([["Nowhere", START]], run(START, 3)))).toEqual([]);
    });
});

describe("choosing the next constellation", () => {
    it("starts today if today's star isn't lit yet, and tomorrow if it is", () => {
        const today = "2026-12-04";
        expect(nextGoalStart(habit([["Crux", START]], run(START, 3)), today)).toBe("2026-12-04");
        expect(nextGoalStart(habit([["Crux", START]], run(START, 4)), today)).toBe("2026-12-05");
    });

    it("counts days kept since the last one was finished", () => {
        expect(nextGoalStart(habit([["Crux", START]], run(START, 7)), "2026-12-07")).toBe("2026-12-06");
    });

    it("swaps a goal that has nothing lit", () => {
        expect(nextGoalStart(habit([["Crux", START]], []), "2026-12-04")).toBe(START);
    });

    it("counts everything so far for a habit that never had a goal", () => {
        expect(nextGoalStart(habit([], ["2026-11-20", "2026-11-18"]), "2026-12-04")).toBe("2026-11-18");
    });

    it("never takes stars away from the goal before", () => {
        for (const kept of [run(START, 2), run(START, 5), run(START, 8)]) {
            const today = "2026-12-08";
            const before = habit([["Crux", START]], kept);
            const after = { ...before, goals: [...before.goals, { constellation: "Lyra", startedOn: nextGoalStart(before, today) }] };
            expect(goalHistory(after)[0].lit).toBe(currentGoal(before).lit);
        }
    });

    it("suggests the smallest one that isn't used", () => {
        expect(suggestConstellation([])).toBe("Crux");
        expect(suggestConstellation([habit([["Crux", START]], [])])).toBe("Triangulum");
    });

    it("doesn't start a new habit on a very long one", () => {
        const shapes = ["Crux", "Triangulum", "Aries", "Lyra", "Cassiopeia", "Orion", "Scorpius", "Hercules"];
        const busy = shapes.map((name) => habit([[name, START]], run(START, 1)));
        const done = habit([["Aries", START]], run(START, 10));
        const all = [...busy.filter((h) => h.goals[0].constellation !== "Aries"), done];
        expect(suggestConstellation(all)).toBe("Perseus");
        expect(suggestConstellation(all, { forNewHabit: true })).toBe("Aries");
    });
});

describe("the whole sky", () => {
    it("shows the furthest along when two habits share a constellation", () => {
        const sky = skyOf([habit([["Crux", START]], run(START, 2)), habit([["Crux", START]], run(START, 4))]);
        expect(sky.Crux.lit).toBe(4);
        expect(sky.Crux.habits).toHaveLength(2);
    });
});
