import { useEffect, useRef, useState } from "react";
import { addDays, formatDate, longDate, weekday } from "../lib/dates";
import "./YearSky.css";

const CELL = 17;
const LARGEST = 5.4;
const LEFT = 38;
const TOP = 24;

/** Like star charts, which draw brighter stars bigger. The area grows with the share kept. */
const radiusOf = ({ due, kept }) => (kept === 0 ? 1.4 : LARGEST * Math.sqrt(0.06 + 0.94 * (kept / due)));

/** A year of days as a field of stars, one column a week. @param days  { date, due, kept }, starting on a Monday */
export default function YearSky({ days }) {
    const [active, setActive] = useState(null); // index of the day being pointed at
    const scroller = useRef(null);
    const weeks = Math.ceil(days.length / 7);
    const width = LEFT + weeks * CELL + 6;
    const height = TOP + 7 * CELL + 4;

    useEffect(() => {
        scroller.current.scrollLeft = scroller.current.scrollWidth; // the latest weeks first on a small screen
    }, []);

    const at = (i) => [LEFT + Math.floor(i / 7) * CELL + CELL / 2, TOP + (i % 7) * CELL + CELL / 2];

    const point = (event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const scale = width / box.width;
        const column = Math.floor(((event.clientX - box.left) * scale - LEFT) / CELL);
        const row = Math.floor(((event.clientY - box.top) * scale - TOP) / CELL);
        const i = column * 7 + row;
        setActive(column >= 0 && row >= 0 && row < 7 && i < days.length ? i : null);
    };

    const step = (event) => {
        const by = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!by) return;
        event.preventDefault();
        setActive((now) => Math.min(days.length - 1, Math.max(0, (now ?? days.length - 1) + (now === null ? 0 : by))));
    };

    // A month is named above the first week that starts in it
    const months = days
        .map((day, i) => ({ i, day }))
        .filter(({ i, day }) => i % 7 === 0 && (i === 0 || day.date.slice(5, 7) !== days[i - 7].date.slice(5, 7)))
        .filter(({ i }, n, all) => n === all.length - 1 || all[n + 1].i - i >= 21);

    const shown = active === null ? null : days[active];

    return (
        <figure className="year">
            <div className="year__scroll" ref={scroller}>
                <div className="year__plot" style={{ minWidth: width }}>
                    <svg
                        viewBox={`0 0 ${width} ${height}`}
                        tabIndex={0}
                        role="img"
                        aria-label="One dot for each day of the past year, bigger the more you kept. Use the arrow keys to read them."
                        onPointerMove={point}
                        onPointerDown={point}
                        onPointerLeave={() => setActive(null)}
                        onKeyDown={step}
                        onBlur={() => setActive(null)}
                    >
                        {months.map(({ i, day }) => (
                            <text key={day.date} x={at(i)[0] - LARGEST} y={13}>
                                {formatDate(day.date, { month: "short" })}
                            </text>
                        ))}
                        {["Mon", "Wed", "Fri", "Sun"].map((name, n) => (
                            <text key={name} x={0} y={TOP + n * 2 * CELL + CELL / 2 + 4}>
                                {name}
                            </text>
                        ))}
                        {days.map((day, i) => {
                            const [cx, cy] = at(i);
                            return <circle key={day.date} cx={cx} cy={cy} r={radiusOf(day)} className={day.kept ? "is-kept" : day.due ? "is-missed" : "is-free"} />;
                        })}
                        {shown && <circle className="year__ring" cx={at(active)[0]} cy={at(active)[1]} r={LARGEST + 3} />}
                    </svg>
                    {shown && (
                        <div
                            className={`tip ${at(active)[0] > width * 0.75 ? "tip--left" : ""}`}
                            style={{ left: `${(at(active)[0] / width) * 100}%`, top: `${((at(active)[1] + CELL * 0.7) / height) * 100}%` }}
                        >
                            <strong>{shown.due ? `${shown.kept} of ${shown.due} kept` : "Nothing due"}</strong>
                            <span>{longDate(shown.date)}</span>
                        </div>
                    )}
                </div>
            </div>
            <figcaption className="year__key">
                <svg viewBox="0 0 92 16" aria-hidden="true">
                    <circle className="is-missed" cx="6" cy="8" r="1.4" />
                    {[0.25, 0.5, 0.75, 1].map((share, i) => (
                        <circle key={share} className="is-kept" cx={24 + i * 19} cy="8" r={radiusOf({ due: 1, kept: share })} />
                    ))}
                </svg>
                From nothing kept to everything kept
            </figcaption>
            <p className="sr-only" aria-live="polite">
                {shown && `${longDate(shown.date)}: ${shown.due ? `${shown.kept} of ${shown.due} kept` : "nothing due"}`}
            </p>
        </figure>
    );
}

/** Where the chart starts: a year before today, on a Monday so that every column is a whole week. */
export function firstDayShown(today) {
    const yearAgo = addDays(today, -364);
    return addDays(yearAgo, 1 - weekday(yearAgo));
}
