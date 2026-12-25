import { useCallback } from "react";
import { useHabits } from "./habits";
import { useToast } from "./toasts";

/** Ends the pause of these habits, and says how it went. */
export function useStartAgain() {
    const { startAgain } = useHabits();
    const toast = useToast();

    return useCallback(
        async (paused, message = paused.length === 1 ? `${paused[0].name} is back.` : "They're all back.") => {
            try {
                await startAgain(paused.map((habit) => habit.id));
                toast({ message });
            } catch (error) {
                toast({ tone: "error", message: error.message });
            }
        },
        [startAgain, toast],
    );
}
