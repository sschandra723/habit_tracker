// Days that were marked but haven't reached the server yet.
//
// Marking a day shows at once and is written here first, so it survives a closed tab, a lost
// connection or a server that takes a minute to wake up. Each day has one entry holding the
// latest choice, so marking and unmarking quickly ends up right whatever order replies arrive in.

import { local } from "./storage";

const RETRY_MS = 15_000;

/**
 * @param storeAs    localStorage key, or null to keep entries only while the page is open
 * @param send       (entry) => Promise, saves one day
 * @param onRefused  (entry, error) => void, the server said no and trying again won't help
 * @param onChange   (count, stuck) => void, how many days are unsaved, and whether the last try failed
 */
export function createOutbox({ storeAs, send, onRefused, onChange }) {
    const entries = new Map(Object.entries((storeAs && local.getJSON(storeAs)) ?? {}));
    const saved = new Map(); // the same entries once they've been sent, with the time
    let running = false;
    let stuck = false;
    let timer = null;

    const changed = () => {
        if (storeAs && entries.size) local.setJSON(storeAs, Object.fromEntries(entries));
        else if (storeAs) local.remove(storeAs);
        onChange(entries.size, stuck);
    };

    async function flush() {
        if (running) return;
        running = true;
        clearTimeout(timer);
        try {
            while (entries.size) {
                const [key, entry] = entries.entries().next().value;
                try {
                    await send(entry);
                    saved.set(key, { ...entry, at: Date.now() });
                    if (entries.get(key) === entry) entries.delete(key); // unless it changed in the meantime
                    stuck = false;
                } catch (error) {
                    if (error.isTemporary || error.status === 401) {
                        stuck = true;
                        timer = setTimeout(flush, RETRY_MS);
                        return;
                    }
                    entries.delete(key);
                    onRefused(entry, error);
                }
                changed();
            }
        } finally {
            running = false;
            changed();
        }
    }

    return {
        add(habitId, date, kept) {
            const key = `${habitId}/${date}`;
            entries.delete(key);
            entries.set(key, { habitId, date, kept });
            changed();
            flush();
        },
        flush,
        /**
         * Put choices the server's list may have missed back on top of it: the unsaved ones, and any
         * saved after the list was asked for.
         */
        applyTo(habits, askedAt) {
            const missed = [...[...saved.values()].filter((entry) => entry.at >= askedAt), ...entries.values()];
            return habits.map((habit) =>
                missed.filter((entry) => entry.habitId === habit.id).reduce((result, { date, kept }) => withDay(result, date, kept), habit),
            );
        },
        forgetHabit(habitId) {
            for (const [key, entry] of entries) if (entry.habitId === habitId) entries.delete(key);
            changed();
        },
        clear() {
            entries.clear();
            stuck = false;
            clearTimeout(timer);
            changed();
        },
        stop: () => clearTimeout(timer),
        size: () => entries.size,
    };
}

/** The habit with one day marked or unmarked. */
export function withDay(habit, date, kept) {
    const rest = habit.completedDates.filter((day) => day !== date);
    return { ...habit, completedDates: kept ? [...rest, date].sort() : rest };
}
