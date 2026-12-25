const PATHS = {
    today: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM8.5 12.2l2.4 2.4 4.7-5",
    sky: "M4 8.5 9 14l3.5-7 4 9L20.5 9M4 8.5h.01M9 14h.01M12.5 7h.01M16.5 16h.01M20.5 9h.01",
    insights: "M5 19V11M12 19V5M19 19v-6",
    plus: "M12 5v14M5 12h14",
    person: "M12 12a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5ZM5 20c.6-3.4 3.4-5.3 7-5.3s6.4 1.9 7 5.3",
    back: "M14.5 5.5 8 12l6.5 6.5",
    forward: "M9.5 5.5 16 12l-6.5 6.5",
    close: "M6 6l12 12M18 6 6 18",
    minus: "M5 12h14",
    check: "M5 12.5 10 17.5 19.5 7",
    sun: "M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6ZM12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1",
    moon: "M19.5 14.3A8 8 0 0 1 9.7 4.5a8 8 0 1 0 9.8 9.8Z",
};

/** Decorative by default. Give it a title only when no text beside it says the same thing. */
export default function Icon({ name, title }) {
    return (
        <svg className="icon" viewBox="0 0 24 24" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
            <path d={PATHS[name]} strokeWidth={name === "sky" ? 1.5 : undefined} />
        </svg>
    );
}
