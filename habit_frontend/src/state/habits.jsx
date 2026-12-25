import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { nextGoalStart, skyOf, suggestConstellation } from "../lib/goals";
import { createOutbox, withDay } from "../lib/outbox";
import { accountStorage } from "../lib/accountStorage";
import { local } from "../lib/storage";
import { useAuth } from "./auth";
import { useToast } from "./toasts";
import { useToday } from "./today";

const CACHE = "habits";
const HabitsContext = createContext(null);

/**
 * The habits, and every way to change them.
 *
 * What was last seen is shown at once and refreshed in the background, so the app is usable
 * while a sleeping server wakes up. Marking a day never waits for the server at all; see
 * lib/outbox.js.
 */
export function HabitsProvider({ children }) {
    const { api, mode } = useAuth();
    const toast = useToast();
    const today = useToday();

    const [cached] = useState(() => (mode === "account" ? accountStorage.getJSON(CACHE) : null));
    const [habits, setHabits] = useState(cached ?? []);
    const [status, setStatus] = useState(cached ? "ready" : "loading"); // loading, ready or failed
    const [problem, setProblem] = useState(null);
    const [unsaved, setUnsaved] = useState({ count: 0, stuck: false });

    const latest = useRef(habits);
    useEffect(() => {
        latest.current = habits;
        if (mode === "account" && status === "ready") accountStorage.setJSON(CACHE, habits);
    }, [habits, mode, status]);

    const patch = useCallback((id, change) => setHabits((all) => all.map((habit) => (habit.id === id ? change(habit) : habit))), []);

    // ── Days ─────────────────────────────────────────────────────────────

    const outbox = useMemo(
        () =>
            // eslint-disable-next-line react-hooks/refs -- `latest` is read when the server answers, not while rendering
            createOutbox({
                storeAs: mode === "account" ? "unsavedDays" : null,
                storage: accountStorage,
                send: ({ habitId, date, kept }) => (kept ? api.keep(habitId, date) : api.undo(habitId, date)),
                onChange: (count, stuck) => setUnsaved({ count, stuck }),
                onRefused({ habitId, date, kept }, error) {
                    const habit = latest.current.find((h) => h.id === habitId);
                    if (!habit) return;
                    patch(habitId, (h) => withDay(h, date, !kept));
                    toast({ tone: "error", message: `${habit.name} couldn't be ${kept ? "marked" : "unmarked"}. ${error.message}` });
                },
            }),
        [api, mode, patch, toast],
    );

    useEffect(() => {
        outbox.open();
        const retry = () => document.visibilityState === "visible" && outbox.flush();
        window.addEventListener("online", retry);
        document.addEventListener("visibilitychange", retry);
        return () => {
            window.removeEventListener("online", retry);
            document.removeEventListener("visibilitychange", retry);
            outbox.close();
        };
    }, [outbox]);

    // ── Loading ──────────────────────────────────────────────────────────

    const edits = useRef(0); // goes up with every habit created, changed or deleted

    /** The list from the server. If a habit changed while it was on its way it's already out of date, so ask again. */
    const ask = useCallback(async () => {
        let before, askedAt, fresh;
        do {
            before = edits.current;
            askedAt = Date.now();
            fresh = await api.habits();
        } while (edits.current !== before);
        return { fresh, askedAt };
    }, [api]);

    const load = useCallback(
        () =>
            ask().then(
                ({ fresh, askedAt }) => {
                    setHabits(outbox.applyTo(fresh, askedAt));
                    setProblem(null);
                    setStatus("ready");
                    outbox.flush();
                },
                (error) => {
                    setProblem(error.message);
                    setStatus((now) => (now === "ready" ? now : "failed")); // what was last seen beats an error page
                },
            ),
        [ask, outbox],
    );

    useEffect(() => {
        load();
    }, [load]);

    const retry = useCallback(() => {
        setStatus("loading");
        return load();
    }, [load]);

    // Habits from the first version kept their goal in the browser, or never had one. Give each a goal
    // on the server that counts every day so far, so nobody starts again from an empty sky.
    const moved = useRef(new Set());
    useEffect(() => {
        if (status !== "ready" || mode !== "account") return;
        for (const habit of habits) {
            if (habit.goals.length || moved.current.has(habit.id)) continue;
            moved.current.add(habit.id);
            const chosenBefore = local.get(`habit_goal_${habit.id}`);
            const name = chosenBefore ?? suggestConstellation(latest.current);
            api.setGoal(habit.id, name, nextGoalStart(habit, today))
                .then((saved) => {
                    edits.current++;
                    patch(habit.id, (h) => ({ ...h, goals: saved.goals }));
                    local.remove(`habit_goal_${habit.id}`);
                })
                .catch(() => moved.current.delete(habit.id));
            return; // one at a time, so each gets a constellation of its own
        }
    }, [api, habits, mode, patch, status, today]);

    // ── Everything else waits for the server, because it can say no ──────

    const actions = useMemo(
        () => ({
            /** Mark or unmark a day. Shown immediately, saved in the background. */
            setDay(id, date, kept) {
                patch(id, (habit) => withDay(habit, date, kept));
                outbox.add(id, date, kept);
            },
            async create(details) {
                const habit = await api.createHabit(details);
                edits.current++;
                setHabits((all) => [...all, habit]);
                return habit;
            },
            async update(id, details) {
                const saved = await api.updateHabit(id, details);
                edits.current++;
                patch(id, (habit) => ({ ...habit, name: saved.name, description: saved.description, schedule: saved.schedule }));
            },
            async chooseConstellation(id, name) {
                const habit = latest.current.find((h) => h.id === id);
                const saved = await api.setGoal(id, name, nextGoalStart(habit, today));
                edits.current++;
                patch(id, (h) => ({ ...h, goals: saved.goals }));
            },
            async remove(id) {
                await api.deleteHabit(id);
                edits.current++;
                outbox.forgetHabit(id);
                setHabits((all) => all.filter((habit) => habit.id !== id));
            },
            retry,
            saveNow: outbox.flush,
        }),
        [api, retry, outbox, patch, today],
    );

    const value = useMemo(
        () => ({
            habits,
            status,
            problem,
            unsaved,
            today,
            sky: skyOf(habits),
            ...actions,
        }),
        [habits, status, problem, unsaved, today, actions],
    );

    return <HabitsContext value={value}>{children}</HabitsContext>;
}

export const useHabits = () => use(HabitsContext);
