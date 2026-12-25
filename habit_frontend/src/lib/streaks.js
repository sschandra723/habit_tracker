// The streak rules. The server has the same ones in StreakCalculator.java, and both are tested
// against habit_tracker/src/test/resources/streak-cases.json.
//
// - Today never breaks a streak. Until the day is over it just hasn't been kept yet.
// - Days the habit isn't due, or is paused, are skipped, but still count if they were kept.
// - Any other missed day ends the streak.

import { addDays } from "./dates";
import { isDue } from "./days";

const upTo = (today, kept) => [...new Set(kept)].filter((day) => day <= today).sort();

const breaksStreak = (habit, missed, today) => missed !== today && isDue(habit, missed);

/** Days kept in the streak that is still alive. */
export function currentStreak(habit, today) {
    const days = upTo(today, habit.completedDates);
    if (days.length === 0) return 0;

    const done = new Set(days);
    let streak = 0;
    for (let day = today; day >= days[0]; day = addDays(day, -1)) {
        if (done.has(day)) streak++;
        else if (breaksStreak(habit, day, today)) break;
    }
    return streak;
}

/** Days kept in the longest streak so far. */
export function bestStreak(habit, today) {
    const days = upTo(today, habit.completedDates);
    if (days.length === 0) return 0;

    const done = new Set(days);
    let best = 0;
    let streak = 0;
    for (let day = days[0]; day <= today; day = addDays(day, 1)) {
        if (done.has(day)) best = Math.max(best, ++streak);
        else if (breaksStreak(habit, day, today)) streak = 0;
    }
    return best;
}

/**
 * How many of the days a habit was due were kept, from one date to another.
 * Today only counts once it's kept, so the figure never drops just because it's morning.
 */
export function dueAndKept(habit, from, today) {
    const done = new Set(habit.completedDates);
    let due = 0;
    let met = 0;
    for (let day = from; day <= today; day = addDays(day, 1)) {
        if (!isDue(habit, day)) continue;
        if (done.has(day)) {
            due++;
            met++;
        } else if (day !== today) {
            due++;
        }
    }
    return { due, met };
}
