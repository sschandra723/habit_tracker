// The sums behind the Insights page.

import { addDays, weekday } from "./dates";
import { isDue } from "./days";

/** The first day a habit could have been kept. Older habits have no creation date, only days. */
export const startOf = (habit, today) => [habit.createdOn, habit.completedDates[0]].filter(Boolean).sort()[0] ?? today;

/**
 * For each day, how many habits were due and how many of those were kept.
 *
 * Today only counts what's been kept so far, so nothing looks missed before the day is over.
 * A day kept without being due counts as both, so extra effort never lowers the share.
 */
export function dayByDay(habits, from, today) {
    const known = habits.map((habit) => ({ habit, start: startOf(habit, today), kept: new Set(habit.completedDates) }));
    const days = [];
    for (let date = from; date <= today; date = addDays(date, 1)) {
        let due = 0;
        let kept = 0;
        for (const { habit, start, kept: days } of known) {
            if (days.has(date)) {
                due++;
                kept++;
            } else if (date !== today && date >= start && isDue(habit, date)) {
                due++;
            }
        }
        days.push({ date, due, kept });
    }
    return days;
}

/** Share kept from 0 to 1, or null if nothing was due. */
export function shareOf(days) {
    const due = days.reduce((sum, day) => sum + day.due, 0);
    return due === 0 ? null : days.reduce((sum, day) => sum + day.kept, 0) / due;
}

/** Share kept on each weekday, Monday first. */
export const byWeekday = (days) => [1, 2, 3, 4, 5, 6, 7].map((iso) => shareOf(days.filter((day) => weekday(day.date) === iso)));

/** The same days cut into weeks that end today, oldest first. */
export function byWeek(days) {
    const weeks = [];
    for (let end = days.length; end > 0; end -= 7) weeks.unshift(shareOf(days.slice(Math.max(0, end - 7), end)));
    return weeks;
}

/** The hardest weekday, if one really stands out from the rest. Null otherwise. */
export function hardestWeekday(shares) {
    const known = shares.map((share, i) => ({ share, iso: i + 1 })).filter(({ share }) => share !== null);
    if (known.length < 3) return null;
    known.sort((a, b) => a.share - b.share);
    const others = known.slice(1).reduce((sum, { share }) => sum + share, 0) / (known.length - 1);
    return others - known[0].share >= 0.1 ? known[0] : null;
}
