// The app with a made-up history and no server, for looking around without an account.
// It answers the same calls as the real API and lasts until the tab is closed.

import { constellation } from "../sky/constellations";
import { addDays, EVERY_DAY, todayISO, weekday } from "./dates";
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
    { name: "Practise coding", description: "Half an hour counts", schedule: [1, 2, 3, 4, 5], days: 104, rate: 0.86, run: 9, path: ["Lyra", "Orion", "Hercules"] },
    { name: "Phone out of the bedroom", description: "", schedule: EVERY_DAY, days: 6, rate: 0, run: 4, path: ["Crux"] },
    { name: "Gym", description: "Legs on Friday", schedule: [1, 3, 5], days: 66, rate: 0.8, run: 7, path: ["Andromeda"] },
    { name: "Call home", description: "", schedule: [7], days: 44, rate: 0.9, run: 20, path: ["Triangulum"] },
];

/** @param rate how often it was kept  @param run how many days before today it was kept without a miss */
function sample({ name, description, schedule, days, rate, run, path }, id, today) {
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
    return { id, name, description, schedule, createdOn: addDays(today, -days), goals, completedDates };
}

export const sampleHabits = (today) => SAMPLES.map((habit, i) => sample(habit, i + 1, today));

function freshDemo() {
    const today = todayISO();
    return { made: today, nextId: SAMPLES.length + 1, user: { id: 0, name: "Demo", email: "" }, habits: sampleHabits(today) };
}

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
        async createHabit({ name, description, schedule, constellation: shape, startsOn }) {
            const state = load();
            const habit = {
                id: state.nextId++,
                name,
                description,
                schedule,
                createdOn: startsOn,
                goals: [{ constellation: shape, startedOn: startsOn }],
                completedDates: [],
            };
            state.habits.push(habit);
            save(state);
            return habit;
        },
        updateHabit: (id, details) => change(id, (habit) => Object.assign(habit, details)),
        async deleteHabit(id) {
            const state = load();
            state.habits = state.habits.filter((habit) => habit.id !== id);
            save(state);
        },
        setGoal: (id, shape, startedOn) =>
            change(id, (habit) => {
                habit.goals = [...habit.goals.filter((goal) => goal.startedOn < startedOn), { constellation: shape, startedOn }];
            }),
        keep: (id, date) => change(id, (habit) => (habit.completedDates = [...new Set([...habit.completedDates, date])].sort())),
        undo: (id, date) => change(id, (habit) => (habit.completedDates = habit.completedDates.filter((day) => day !== date))),
    };
}
