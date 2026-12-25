// How days turn into stars.
//
// A habit has a list of goals, each a constellation and the day it was started.
// A day kept lights one star in whichever constellation was the goal that day; days filled in
// from before the first goal count towards the first. Missing a day ends the streak but never
// puts a star out, and a finished constellation stays finished.

import { CONSTELLATIONS, constellation } from "../sky/constellations";
import { addDays } from "./dates";

/** Every constellation the habit has worked towards, oldest first, with the days that lit its stars. */
export function goalHistory(habit) {
    const kept = [...habit.completedDates].sort();
    const history = [];
    habit.goals.forEach((goal, i) => {
        const shape = constellation(goal.constellation);
        if (!shape) return;
        const end = habit.goals[i + 1]?.startedOn;
        const dates = kept.filter((day) => (i === 0 || day >= goal.startedOn) && (!end || day < end));

        // Coming back to a constellation that was left unfinished picks up where it stopped
        const unfinished = history.find((past) => past.name === shape.name && !past.formedOn);
        const lit = unfinished ? [...unfinished.dates, ...dates] : dates;
        const entry = {
            name: shape.name,
            days: shape.days,
            startedOn: goal.startedOn,
            dates: lit.slice(0, shape.days),
            lit: Math.min(lit.length, shape.days),
            formedOn: lit[shape.days - 1] ?? null,
        };
        if (unfinished) history.splice(history.indexOf(unfinished), 1);
        history.push(entry);
    });
    return history;
}

/** The constellation being worked towards now, or null for an older habit that never had one. */
export const currentGoal = (habit) => goalHistory(habit).at(-1) ?? null;

/** Every constellation with at least one star lit or being worked towards, across all habits. */
export function skyOf(habits) {
    const sky = {};
    for (const habit of habits) {
        for (const goal of goalHistory(habit)) {
            const entry = (sky[goal.name] ??= { name: goal.name, days: goal.days, lit: 0, formedOn: null, dates: [], habits: [] });
            if (!entry.habits.includes(habit)) entry.habits.push(habit);
            if (goal.lit > entry.lit) Object.assign(entry, { lit: goal.lit, formedOn: goal.formedOn, dates: goal.dates });
        }
    }
    return sky;
}

const LONG_GOAL = 45;

/**
 * The smallest constellation with nothing lit in it yet, so every habit gets a figure of its own.
 * A new habit needs a win soon, though: once only long ones are left, it gets the smallest that
 * no other habit is busy with, even if it's been formed before.
 */
export function suggestConstellation(habits, { forNewHabit = false } = {}) {
    const sky = skyOf(habits);
    const goals = habits.map(currentGoal);
    const busy = new Set(goals.filter((goal) => goal && !goal.formedOn).map((goal) => goal.name));
    const untouched = CONSTELLATIONS.find((c) => !sky[c.name] && (!forNewHabit || c.days <= LONG_GOAL));
    return (untouched ?? CONSTELLATIONS.find((c) => !busy.has(c.name)) ?? CONSTELLATIONS[0]).name;
}

/** The first day that should count towards a newly chosen constellation. */
export function nextGoalStart(habit, today) {
    const goal = currentGoal(habit);
    if (!goal) return [...habit.completedDates].sort()[0] ?? today; // an older habit: count everything so far
    if (goal.formedOn) return addDays(goal.formedOn, 1); // days kept since it was finished aren't wasted
    if (goal.lit === 0) return goal.startedOn; // nothing lit yet, so simply swap it
    return habit.completedDates.includes(today) ? addDays(today, 1) : today; // today's star stays where it is
}
