import { useCallback } from "react";
import { currentGoal } from "../lib/goals";
import { withDay } from "../lib/outbox";
import { sendSpark } from "../sky/spark";
import { useHabits } from "./habits";
import { useSky } from "./sky";

const ADMIRE_MS = 1300; // time to watch the last star light before the celebration takes over

/**
 * Marks a day and, if that earns a star, sends a spark from the button to it.
 *
 * @param onFormed  ({ habit, goal }) => void, called once the last star of a constellation is lit
 * @returns (habit, day, { kept, amount }, button) => void, the amount only for habits that are counted
 */
export function useKeeping(onFormed) {
    const { setDay } = useHabits();
    const sky = useSky();

    return useCallback(
        (habit, day, { kept, amount }, button) => {
            const before = currentGoal(habit);
            const after = currentGoal(withDay(habit, day, kept, amount));
            const lightsUp = kept && after && after.lit > (before?.lit ?? 0);
            const forms = lightsUp && after.formedOn && !before.formedOn;
            const index = lightsUp ? after.lit - 1 : null;

            if (lightsUp) sky?.hold(after.name, index); // dark until the spark gets there
            setDay(habit.id, day, kept, amount);
            if (!lightsUp) return;

            // One frame later the camera knows where it's going, and so where the star will be
            requestAnimationFrame(() => {
                let wait = 0;
                if (sky && !sky.still) {
                    const box = button.getBoundingClientRect();
                    const travel = sendSpark([box.left + box.width / 2, box.top + box.height / 2], sky.positionOf(after.name, index));
                    wait = Math.max(travel, sky.arrivesIn());
                    sky.light(after.name, index, wait);
                }
                if (forms) setTimeout(() => onFormed({ habit, goal: after }), wait + (sky?.still ? 300 : ADMIRE_MS));
            });
        },
        [onFormed, setDay, sky],
    );
}
