// Days that were marked but haven't reached the server yet.
//
// Marking a day shows at once and is written here first, so it survives a closed tab, a lost
// connection or a server that takes a minute to wake up. Each day has one entry holding the
// latest choice, so marking and unmarking quickly ends up right whatever order replies arrive in.

import { local } from "./storage";

const RETRY_MS = 15_000;

/**
 * @param storeAs    the name to store them under, or null to keep them only while the page is open
 * @param storage    where to store them
 * @param send       (entry) => Promise, saves one day
 * @param onRefused  (entry, error) => void, the server said no and trying again won't help
 * @param onChange   (count, stuck) => void, how many days are unsaved, and whether the last try failed
 */
export function createOutbox({ storeAs, storage = local, send, onRefused, onChange }) {
    const entries = new Map(Object.entries((storeAs && storage.getJSON(storeAs)) ?? {}));
    const saved = new Map(); // the same entries once they've been sent, with the time
    let running = false;
    let stuck = false;
    let timer = null;
    let closed = false;

    const changed = () => {
        if (closed) return; // what's stored by now may be someone else's
        if (storeAs && entries.size) storage.setJSON(storeAs, Object.fromEntries(entries));
        else if (storeAs) storage.remove(storeAs);
        onChange(entries.size, stuck);
    };

    async function flush() {
        if (running || closed) return;
        running = true;
        clearTimeout(timer);
        try {
            while (entries.size) {
                const [key, entry] = entries.entries().next().value;
                try {
                    await send(entry);
                    if (closed) return;
                    saved.set(key, { ...entry, at: Date.now() });
                    if (entries.get(key) === entry) entries.delete(key); // unless it changed in the meantime
                    stuck = false;
                } catch (error) {
                    if (closed) return;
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
        /** @param amount how much was done, only for habits that are counted */
        add(habitId, date, kept, amount) {
            const key = `${habitId}/${date}`;
            entries.delete(key);
            entries.set(key, amount === undefined ? { habitId, date, kept } : { habitId, date, kept, amount });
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
                missed.filter((entry) => entry.habitId === habit.id).reduce((result, { date, kept, amount }) => withDay(result, date, kept, amount), habit),
            );
        },
        forgetHabit(habitId) {
            for (const [key, entry] of entries) if (entry.habitId === habitId) entries.delete(key);
            changed();
        },
        /** Stops for good unless it's opened again. Whatever wasn't sent stays stored for next time. */
        close() {
            closed = true;
            clearTimeout(timer);
        },
        open() {
            closed = false;
            flush();
        },
        size: () => entries.size,
    };
}

/** The habit with one day marked or unmarked, or with that much done. */
export function withDay(habit, date, kept, amount = kept ? habit.target : 0) {
    const rest = habit.completedDates.filter((day) => day !== date);
    const changed = { ...habit, completedDates: kept ? [...rest, date].sort() : rest };
    if (!habit.target) return changed;
    const amounts = { ...habit.amounts };
    if (amount > 0) amounts[date] = amount;
    else delete amounts[date];
    return { ...changed, amounts };
}
