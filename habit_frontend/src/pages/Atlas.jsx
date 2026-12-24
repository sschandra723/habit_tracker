import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import MiniFigure from "../components/MiniFigure";
import SkyWindow from "../components/SkyWindow";
import { useTitle } from "../lib/arrival";
import { shortDate } from "../lib/dates";
import { constellation, CONSTELLATIONS, TOTAL_STARS } from "../sky/constellations";
import { overheadRA } from "../sky/geometry";
import { useHabits } from "../state/habits";
import { useSky } from "../state/sky";
import "./Atlas.css";

const overheadNow = () => ({ ra: overheadRA(), dec: 20, fov: 95 });

/** The whole sky, to wander around in. */
export default function Atlas() {
    const { sky: progress, today } = useHabits();
    const sky = useSky();
    useTitle("Your sky");
    const [picked, setPicked] = useState(null);
    const [look, setLook] = useState(overheadNow);

    const lit = Object.fromEntries(Object.values(progress).map((entry) => [entry.name, entry.lit]));
    const formed = CONSTELLATIONS.filter((c) => lit[c.name] === c.days).length;
    const stars = Object.values(lit).reduce((sum, count) => sum + count, 0);

    const pick = (name) => {
        setPicked(name);
        if (name) setLook({ name, room: 1.7 });
    };

    return (
        <main id="page" className="atlas">
            <SkyWindow
                className="atlas__sky"
                look={look}
                focus={picked}
                lit={lit}
                dates={picked ? progress[picked]?.dates : []}
                names
                explore
                onPick={pick}
                label="Map of the night sky. Drag it, or use the arrow keys, to look around. Plus and minus zoom."
            />

            <div className="atlas__info" aria-live="polite">
                {picked ? (
                    <About name={picked} entry={progress[picked]} today={today} onClose={() => pick(null)} />
                ) : (
                    <>
                        <h1>Your sky</h1>
                        <p>
                            {formed} of {CONSTELLATIONS.length} constellations formed, {stars} of {TOTAL_STARS} stars lit.
                        </p>
                        <p className="atlas__soft">You're facing the stars that are highest right now, going by your clock.</p>
                    </>
                )}
            </div>

            <div className="atlas__tools">
                <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => sky?.zoom(0.75)}>
                    <Icon name="plus" />
                </button>
                <button type="button" className="icon-button" aria-label="Zoom out" onClick={() => sky?.zoom(1.33)}>
                    <Icon name="minus" />
                </button>
                <button
                    type="button"
                    className="atlas__now"
                    onClick={() => {
                        setPicked(null);
                        setLook(overheadNow());
                    }}
                >
                    Overhead now
                </button>
            </div>

            <ul className="atlas__list" aria-label="Constellations">
                {CONSTELLATIONS.map(({ name, days }) => (
                    <li key={name}>
                        <button type="button" aria-pressed={picked === name} onClick={() => pick(name)}>
                            <MiniFigure name={name} lit={lit[name] ?? 0} />
                            <span>{name}</span>
                            <span className="sr-only">
                                , {lit[name] ?? 0} of {days} stars lit
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
        </main>
    );
}

function About({ name, entry, today, onClose }) {
    const { days, note, month } = constellation(name);
    const whose = entry?.habits.map((habit) => habit.name).join(" and ");
    return (
        <>
            <button type="button" className="icon-button atlas__close" aria-label="Close" onClick={onClose}>
                <Icon name="close" />
            </button>
            <h1>{name}</h1>
            <p>
                {!entry
                    ? `${days} days, ${days} stars. Nobody's lighting it yet.`
                    : entry.formedOn
                      ? `Formed on ${shortDate(entry.formedOn, today)} by ${whose}.`
                      : `${entry.lit} of ${days} stars, lit by ${whose}.`}
            </p>
            <p className="atlas__soft">{note}</p>
            <p className="atlas__soft">It's highest on {month} evenings.</p>
            {!entry && (
                <Link to={`/new?constellation=${name}`} className="button button--main atlas__start" viewTransition>
                    Light it with a new habit
                </Link>
            )}
        </>
    );
}
