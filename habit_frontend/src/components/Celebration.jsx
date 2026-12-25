import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { focusHeading, useTitle } from "../lib/arrival";
import { constellation, CONSTELLATIONS } from "../sky/constellations";
import { savePicture } from "../sky/poster";
import { useHabits } from "../state/habits";
import { useSky } from "../state/sky";
import { useTheme } from "../state/theme";
import { useToast } from "../state/toasts";
import SkyWindow from "./SkyWindow";
import "./Celebration.css";

/** The last star of a constellation has just been lit. Everything else steps aside for a moment. */
export default function Celebration({ habit, goal, back, onDone }) {
    const sky = useSky();
    const { sky: progress } = useHabits();
    const { theme } = useTheme();
    const toast = useToast();
    const heading = useRef(null);
    const [saving, setSaving] = useState(false);

    const formed = CONSTELLATIONS.filter((c) => progress[c.name]?.lit === c.days).length;
    const everything = formed === CONSTELLATIONS.length;

    useTitle(`${goal.name} is formed`);
    useEffect(() => {
        window.scrollTo({ top: 0, behavior: "instant" });
        heading.current.focus({ preventScroll: true });
        return () => requestAnimationFrame(focusHeading); // back on the page it interrupted
    }, []);

    useEffect(() => {
        sky?.celebrate(goal.name, sky.arrivesIn() + 100);
    }, [sky, goal.name]);

    const save = async () => {
        setSaving(true);
        try {
            await savePicture({ name: goal.name, detail: `${goal.days} days of ${habit.name}`, theme });
        } catch {
            toast({ tone: "error", message: "The picture couldn't be made on this device." });
        }
        setSaving(false);
    };

    return (
        <div className="celebration">
            <SkyWindow
                className="celebration__sky"
                look={{ name: goal.name, room: 1.35 }}
                focus={goal.name}
                lit={{ [goal.name]: goal.days }}
                dates={goal.dates}
            />
            <main id="page" className="celebration__words">
                <h1 ref={heading} tabIndex={-1}>
                    {goal.name} is formed
                </h1>
                <p className="celebration__what">
                    {goal.days} days of {habit.name}. {everything ? "That was the last one. The whole sky is yours." : "It's in your sky for good now."}
                </p>
                <p className="celebration__note">{constellation(goal.name).note}</p>
                <div className="celebration__next">
                    <Link to={`/habit/${habit.id}?choose`} className="button button--main" viewTransition>
                        Choose the next constellation
                    </Link>
                    <button type="button" className="button" disabled={saving} onClick={save}>
                        {saving ? "Drawing the picture…" : "Save as a picture"}
                    </button>
                    <button type="button" className="button" onClick={onDone}>
                        {back}
                    </button>
                </div>
            </main>
        </div>
    );
}
