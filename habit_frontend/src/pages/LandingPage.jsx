import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Brand from "../components/Brand";
import MarkButton from "../components/MarkButton";
import MiniFigure from "../components/MiniFigure";
import SkyWindow from "../components/SkyWindow";
import ThemeSwitch from "../components/ThemeSwitch";
import YearSky, { firstDayShown } from "../components/YearSky";
import { useTitle } from "../lib/arrival";
import { addDays, EVERY_DAY, formatDate, lastDays, longDate, todayISO } from "../lib/dates";
import { sampleHabits } from "../lib/demo";
import { dayByDay } from "../lib/insights";
import { currentStreak } from "../lib/streaks";
import { constellation, CONSTELLATIONS } from "../sky/constellations";
import { overheadRA } from "../sky/geometry";
import { sendSpark } from "../sky/spark";
import { useAuth } from "../state/auth";
import { useSky } from "../state/sky";
import "./LandingPage.css";

const REPO = "https://github.com/sschandra723/habit_tracker";

export default function LandingPage() {
    const { wakeServer } = useAuth();
    useTitle(null);

    // By the time someone has read the page and signed up, the server is awake
    useEffect(() => {
        wakeServer();
    }, [wakeServer]);

    return (
        <div className="landing">
            <header className="landing__bar">
                <Brand />
                <ThemeSwitch />
                <Link to="/auth" className="landing__sign-in">
                    Sign in
                </Link>
            </header>
            <main id="page">
                <Hero />
                <MissedDay />
                <Range />
                <Year />
                <Practical />
                <Finale />
            </main>
            <footer className="landing__foot">
                <p>
                    Star positions come from the Hipparcos catalogue, by way of{" "}
                    <a href="https://github.com/ofrohn/d3-celestial" className="link">
                        d3-celestial
                    </a>{" "}
                    (
                    <a href="/star-data-licence.txt" className="link">
                        licence
                    </a>
                    ).
                </p>
                <a href={REPO} className="link">
                    Source on GitHub
                </a>
            </footer>
        </div>
    );
}

// ── The app, in one gesture ──────────────────────────────────────────────

const SHAPE = constellation("Orion");
const HEAD_START = 13; // days already kept when the page opens, enough to see who it is
const STEP_MS = 95;

function Hero() {
    const sky = useSky();
    const [still] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const [kept, setKept] = useState(still ? HEAD_START : 0);
    const [arrived, setArrived] = useState(still);
    const [touched, setTouched] = useState(false);
    const [pressed, setPressed] = useState(false);
    const wide = useMemo(() => ({ ra: overheadRA(), dec: 10, fov: 120 }), []);
    const complete = kept === SHAPE.days;

    // Open on the whole sky, turn to Orion, and light its first stars one after another
    useEffect(() => {
        if (!sky || still) return undefined;
        const timers = [setTimeout(() => setArrived(true), 350)];
        for (let i = 0; i < HEAD_START; i++) {
            timers.push(
                setTimeout(() => {
                    setKept((now) => Math.max(now, i + 1));
                    sky.light(SHAPE.name, i);
                }, 1500 + i * STEP_MS),
            );
        }
        return () => timers.forEach(clearTimeout);
    }, [sky, still]);

    const keepDay = (event) => {
        setTouched(true);
        if (complete) {
            setKept(0);
            return;
        }
        const index = kept;
        const box = event.currentTarget.getBoundingClientRect();
        setKept(index + 1);
        setPressed(true);
        setTimeout(() => setPressed(false), 420);
        if (!sky || sky.still) return;
        const travel = sendSpark([box.left + box.width / 2, box.top + box.height / 2], sky.positionOf(SHAPE.name, index));
        sky.light(SHAPE.name, index, travel);
        if (index + 1 === SHAPE.days) sky.celebrate(SHAPE.name, travel + 1200);
    };

    return (
        <section className="hero">
            <SkyWindow
                className="hero__sky"
                look={arrived ? { name: SHAPE.name, room: 1.2 } : wide}
                focus={arrived ? SHAPE.name : null}
                lit={{ [SHAPE.name]: kept }}
            />
            <div className="hero__words">
                <h1>Every day you keep lights a star</h1>
                <p>Choose a habit and a constellation. Each day you keep the habit, one of its real stars lights up, until the whole figure is yours.</p>

                <div className="hero__try">
                    <MarkButton large kept={pressed || complete} label={complete ? "Start again" : `Keep day ${kept + 1}`} onToggle={keepDay} />
                    {/* Read aloud only once someone is pressing, not for every star of the opening */}
                    <p aria-live={touched ? "polite" : "off"}>
                        <strong>{complete ? "Orion is formed" : "Read 20 pages"}</strong>
                        <span>{complete ? "Thirty days. Press to start again" : `Press to keep day ${kept + 1} and light ${SHAPE.stars[kept].name}`}</span>
                    </p>
                </div>

                <div className="hero__ways">
                    <Link to="/auth?tab=signup" className="button button--main">
                        Create your sky
                    </Link>
                    <Link to="/demo" className="button">
                        Look around first
                    </Link>
                </div>
            </div>
        </section>
    );
}

// ── What happens when you miss one ───────────────────────────────────────

const dayName = (day) => formatDate(day, { weekday: "long" });

/** Why the streak is what it is. The numbers alone look wrong to someone who doesn't know the rules. */
function explain(days, kept, today) {
    const yesterday = addDays(today, -1);
    const missed = days.findLast((day) => day < today && !kept.includes(day));
    const stars = kept.length === 1 ? "The star you lit stays lit." : `All ${kept.length} stars stay lit.`;

    if (kept.length === 0) return "Press a day, and the first star lights up.";
    if (!missed) return kept.includes(today) ? "Every day was kept, and Aries is complete." : "Today isn't over yet, so the streak is still going.";
    if (missed !== yesterday) return `${dayName(missed)} was missed, so the streak counts from ${dayName(addDays(missed, 1))}. ${stars}`;
    if (kept.includes(today)) return `${dayName(missed)} was missed, so a new streak started today. ${stars}`;
    return `${dayName(missed)} was missed, so the streak is over. ${stars}`;
}

function MissedDay() {
    const [today] = useState(todayISO);
    const days = useMemo(() => lastDays(10, today), [today]);
    const [kept, setKept] = useState(() => days.filter((_, i) => i !== 5));
    const streak = currentStreak({ completedDates: kept, schedule: EVERY_DAY }, today);

    const toggle = (day) => setKept((now) => (now.includes(day) ? now.filter((d) => d !== day) : [...now, day]));

    return (
        <section className="landing__part missed">
            <div>
                <h2>Miss a day and the stars stay lit</h2>
                <p>
                    Your streak starts again, because that's what a streak is. But nothing you've lit goes out, and a finished constellation is yours for good.
                </p>
            </div>
            <div className="missed__try">
                <p className="missed__hint">Ten days of a habit. Press one to take it away or give it back.</p>
                <div className="missed__days">
                    {days.map((day) => (
                        <button key={day} type="button" className="missed__day" aria-pressed={kept.includes(day)} aria-label={`${longDate(day)}${day === today ? ", today" : ""}`} onClick={() => toggle(day)}>
                            {formatDate(day, { weekday: "narrow" })}
                        </button>
                    ))}
                    {streak > 0 && <span className="missed__streak" style={{ gridColumn: `${days.length - streak + (kept.includes(today) ? 1 : 0)} / span ${streak}` }} />}
                    <span className="missed__today" aria-hidden="true">
                        Today
                    </span>
                </div>
                <div aria-live="polite">
                    <p className="missed__why">{explain(days, kept, today)}</p>
                    <div className="missed__result">
                        <p>
                            <strong>{streak}</strong> {streak === 1 ? "day" : "days"} in a row
                        </p>
                        <p>
                            <strong>{kept.length}</strong> of 10 stars in Aries
                        </p>
                        <MiniFigure name="Aries" lit={kept.length} />
                    </div>
                </div>
            </div>
        </section>
    );
}

// ── The goals ────────────────────────────────────────────────────────────

function Range() {
    return (
        <section className="landing__part">
            <div className="landing__intro">
                <h2>Eleven constellations, from five days to a hundred and fifty</h2>
                <p>They're drawn from a real star catalogue, one star for each day, so you can step outside and find the one you're working on.</p>
            </div>
            <ol className="range">
                {CONSTELLATIONS.map(({ name, days }) => (
                    <li key={name} style={{ "--size": 4.4 + 7.4 * Math.sqrt(days / 150) }}>
                        <MiniFigure name={name} lit={days} />
                        <strong>{name}</strong>
                        <span>{days} days</span>
                    </li>
                ))}
            </ol>
        </section>
    );
}

// ── Looking back ─────────────────────────────────────────────────────────

function Year() {
    const days = useMemo(() => {
        const today = todayISO();
        // The demo's habits, plus an older one so the example fills the year
        const older = lastDays(330, addDays(today, -30)).filter((_, i) => (i * 7919) % 11 > 1 && (i < 150 || i > 171));
        return dayByDay([...sampleHabits(today), { schedule: EVERY_DAY, createdOn: older[0], completedDates: older }], firstDayShown(today), today);
    }, []);

    return (
        <section className="landing__part">
            <div className="landing__intro">
                <h2>See a whole year at once</h2>
                <p>Each day is a dot, bigger the more you kept. You'll see the good months, the hardest weekday and how every habit is holding up. This one's an example.</p>
            </div>
            <YearSky days={days} />
        </section>
    );
}

// ── The practical bits ───────────────────────────────────────────────────

const FACTS = [
    ["Only the days you choose", "Gym on Monday, Wednesday and Friday? The days between never break your streak."],
    ["Exams, a trip or a cold?", "Pause one habit or all of them. Your streaks wait until you're back."],
    ["Eight glasses of water", "Count up to a number. The ring fills a little with each one, and the star lights when it's full."],
    ["Reminders that reach you", "Get a notification at the time you pick, even when the app is closed, and mark the day right there."],
    ["Forgot to mark it?", "Go back and fill in the day. The star lights just the same."],
    ["Yours to take away", "Download every day you've kept as a spreadsheet whenever you like."],
];

function Practical() {
    return (
        <section className="landing__part practical">
            <dl>
                {FACTS.map(([title, text]) => (
                    <div key={title}>
                        <dt>{title}</dt>
                        <dd>{text}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/** The page opens up again here, onto the sky the visitor left at the top. */
function Finale() {
    return (
        <section className="finale">
            <h2>The first star is today's</h2>
            <div className="hero__ways">
                <Link to="/auth?tab=signup" className="button button--main">
                    Create your sky
                </Link>
                <Link to="/demo" className="button">
                    Look around first
                </Link>
            </div>
        </section>
    );
}
