// The app with a made-up history and no server, for looking around without an account.
// It answers the same calls as the real API and lasts until the tab is closed.

import { constellation } from "../sky/constellations";
import { complete } from "./api";
import { addDays, EVERY_DAY, todayISO, weekday } from "./dates";
import { withDay } from "./outbox";
import { session } from "./storage";

const KEY = "demo";

/** Random, but the same every time, so the demo looks alike for everyone. */
function sequence(seed) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const SAMPLES = [
    { name: "Read 20 pages", description: "Paper, not a screen", schedule: EVERY_DAY, days: 172, rate: 0.84, run: 16, path: ["Aries", "Cassiopeia", "Scorpius", "Perseus"] },
    { name: "Practise coding", description: "Half an hour counts", schedule: [1, 2, 3, 4, 5], days: 104, rate: 0.86, run: 9, path: ["Aries", "Orion", "Hercules"] },
    { name: "Phone out of the bedroom", description: "", schedule: EVERY_DAY, days: 6, rate: 0, run: 4, path: ["Crux"] },
    { name: "Drink water", description: "", schedule: EVERY_DAY, target: 8, unit: "glasses", soFar: 5, days: 13, rate: 0.7, run: 3, path: ["Lyra"] },
    { name: "Gym", description: "Legs on Friday", schedule: [1, 3, 5], days: 66, rate: 0.8, run: 7, path: ["Andromeda"] },
    { name: "Call home", description: "", schedule: [7], days: 44, rate: 0.9, run: 20, path: ["Triangulum"] },
];

/**
 * @param rate   how often it was kept
 * @param run    how many days before today it was kept without a miss
 * @param soFar  how much of today is done, for a habit that's counted
 */
function sample({ name, description, schedule, target = null, unit = "", soFar, days, rate, run, path }, id, today) {
    const random = sequence(id * 7919);
    const completedDates = [];
    for (let ago = days; ago >= 1; ago--) {
        const day = addDays(today, -ago);
        if (!schedule.includes(weekday(day))) continue;
        const kept = random() < rate; // drawn even when it isn't needed, so changing the run doesn't reshuffle the rest
        if (ago <= run || kept) completedDates.push(day);
    }
    // Each constellation starts the day after the one before it was finished
    const goals = [];
    let used = 0;
    let startedOn = addDays(today, -days);
    for (const next of path) {
        goals.push({ constellation: next, startedOn });
        used += constellation(next).days;
        if (completedDates.length < used) break;
        startedOn = addDays(completedDates[used - 1], 1);
    }
    const amounts = target ? { ...Object.fromEntries(completedDates.map((day) => [day, target])), [today]: soFar } : {};
    return complete({ id, name, description, schedule, target, unit, amounts, createdOn: addDays(today, -days), goals, completedDates });
}

/** What the server does with a pause: where it overlaps an earlier one, the latest wins. */
function withPause(habit, from, until) {
    const overlaps = (pause) => (!until || pause.from <= until) && (!pause.until || pause.until >= from);
    const before = habit.pauses.flatMap((pause) => (!overlaps(pause) ? [pause] : pause.from < from ? [{ from: pause.from, until: addDays(from, -1) }] : []));
    const last = before.find((pause) => pause.until === addDays(from, -1));
    const rest = before.filter((pause) => pause !== last);
    return [...rest, { from: last?.from ?? from, until }].sort((a, b) => (a.from < b.from ? -1 : 1));
}

export const sampleHabits = (today) => SAMPLES.map((habit, i) => sample(habit, i + 1, today));

function freshDemo() {
    const today = todayISO();
    return { made: today, nextId: SAMPLES.length + 1, user: { id: 0, name: "Demo", email: "" }, habits: sampleHabits(today) };
}

/** Counting to one is the same as not counting. */
const counting = (details) => (details.target > 1 ? details : { ...details, target: null, unit: "", step: 1 });

export const demo = {
    isActive: () => session.get(KEY) !== null,
    start: () => session.setJSON(KEY, freshDemo()),
    end: () => session.remove(KEY),
};

export function createDemoApi() {
    const load = () => {
        const saved = session.getJSON(KEY);
        return saved?.made === todayISO() ? saved : freshDemo();
    };
    const save = (state) => session.setJSON(KEY, state);

    const change = async (id, edit) => {
        const state = load();
        const habit = state.habits.find((h) => h.id === id);
        edit(habit);
        save(state);
        return habit;
    };

    return {
        wake: async () => {},
        me: async () => load().user,
        async rename(name) {
            const state = load();
            state.user.name = name;
            save(state);
            return state.user;
        },
        habits: async () => load().habits,
        async createHabit({ constellation: shape, startsOn, ...details }) {
            const state = load();
            const habit = complete({
                ...counting(details),
                id: state.nextId++,
                createdOn: startsOn,
                goals: [{ constellation: shape, startedOn: startsOn }],
                completedDates: [],
            });
            state.habits.push(habit);
            save(state);
            return habit;
        },
        updateHabit: (id, details) => change(id, (habit) => Object.assign(habit, counting(details))),
        async deleteHabit(id) {
            const state = load();
            state.habits = state.habits.filter((habit) => habit.id !== id);
            save(state);
        },
        setGoal: (id, shape, startedOn) =>
            change(id, (habit) => {
                habit.goals = [...habit.goals.filter((goal) => goal.startedOn < startedOn), { constellation: shape, startedOn }];
            }),
        async pause(ids, from, until) {
            const state = load();
            const chosen = state.habits.filter((habit) => !ids.length || ids.includes(habit.id));
            for (const habit of chosen) habit.pauses = withPause(habit, from, until);
            save(state);
            return chosen;
        },
        async startAgain(ids, today) {
            const state = load();
            const chosen = state.habits.filter((habit) => !ids.length || ids.includes(habit.id));
            for (const habit of chosen) {
                const current = habit.pauses.find((pause) => !pause.until || pause.until >= today);
                habit.pauses = habit.pauses.flatMap((pause) => (pause !== current ? [pause] : pause.from < today ? [{ from: pause.from, until: addDays(today, -1) }] : []));
            }
            save(state);
            return chosen;
        },
        keep: (id, date, amount) => change(id, (habit) => Object.assign(habit, withDay(habit, date, !habit.target || amount === undefined || amount >= habit.target, amount))),
        undo: (id, date) => change(id, (habit) => Object.assign(habit, withDay(habit, date, false))),
    };
}
