// What a habit asks for on a given day: whether it's due or resting, and how much has been done.

import { shortDate, weekday } from "./dates";

const covers = (pause, day) => day >= pause.from && (!pause.until || day <= pause.until);

/** The pause a day falls in, if any. */
export const pauseOn = (habit, day) => habit.pauses?.find((pause) => covers(pause, day)) ?? null;

/** The next pause that hasn't begun yet. They're kept in order. */
export const nextPause = (habit, day) => habit.pauses?.find((pause) => pause.from > day) ?? null;

export const describePause = (pause, today) => (pause.until ? `until ${shortDate(pause.until, today)}` : "until you start again");

/** Due on its weekdays, unless it's resting. */
export const isDue = (habit, day) => habit.schedule.includes(weekday(day)) && !pauseOn(habit, day);

export const isKept = (habit, day) => habit.completedDates.includes(day);

// ── Habits that are counted ──────────────────────────────────────────────

/** How much was done that day. A day kept before the habit was counted is a full one. */
export const amountOn = (habit, day) => habit.amounts?.[day] ?? (isKept(habit, day) ? (habit.target ?? 1) : 0);

export const amountText = ({ target, unit }, amount) => `${amount.toLocaleString()} of ${target.toLocaleString()}${unit ? ` ${unit}` : ""}`;

/**
 * What pressing a habit's ring leads to. Pressing a full one takes the last press back.
 * @returns {{ kept: boolean, amount?: number }} the amount only for habits that are counted
 */
export function afterPress(habit, day) {
    if (!habit.target) return { kept: !isKept(habit, day) };
    const now = Math.min(amountOn(habit, day), habit.target);
    const step = habit.step ?? 1;
    const amount = isKept(habit, day) ? Math.max(0, now - step) : Math.min(habit.target, now + step);
    return { kept: amount >= habit.target, amount };
}

const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10_000];

/** How much each press should add, so that nobody has to press thirty times for thirty minutes. */
export const suggestStep = (target) => (target <= 12 ? 1 : (STEPS.findLast((step) => target / step >= 4) ?? 1));
