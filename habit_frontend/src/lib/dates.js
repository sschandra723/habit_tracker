// Every date in the app is a "YYYY-MM-DD" string in the person's own time zone.
// Strings like that sort and compare correctly, and never shift when the clocks change.

const DAY_MS = 86_400_000;

export const WEEKDAYS = [
    { iso: 1, letter: "M", short: "Mon", long: "Monday" },
    { iso: 2, letter: "T", short: "Tue", long: "Tuesday" },
    { iso: 3, letter: "W", short: "Wed", long: "Wednesday" },
    { iso: 4, letter: "T", short: "Thu", long: "Thursday" },
    { iso: 5, letter: "F", short: "Fri", long: "Friday" },
    { iso: 6, letter: "S", short: "Sat", long: "Saturday" },
    { iso: 7, letter: "S", short: "Sun", long: "Sunday" },
];

export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

const pad = (number) => String(number).padStart(2, "0");

const toUTC = (iso) => {
    const [year, month, day] = iso.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
};

/** The local calendar date. Not toISOString(), which in India is still yesterday until 5:30 am. */
export const toISODate = (moment) =>
    `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`;

export const todayISO = () => toISODate(new Date());

export const addDays = (iso, days) => new Date(toUTC(iso) + days * DAY_MS).toISOString().slice(0, 10);

export const daysBetween = (from, to) => Math.round((toUTC(to) - toUTC(from)) / DAY_MS);

/** 1 for Monday to 7 for Sunday, the same numbering the server uses. */
export const weekday = (iso) => ((new Date(toUTC(iso)).getUTCDay() + 6) % 7) + 1;

/** The last so many days, oldest first, ending with the given one. */
export const lastDays = (count, until) => Array.from({ length: count }, (_, i) => addDays(until, i - count + 1));

/** The app is in English, so dates follow the reader's kind of English and never another language. */
const locale = () => (navigator.language?.startsWith("en") ? navigator.language : "en-GB");

export const formatDate = (iso, options) =>
    new Intl.DateTimeFormat(locale(), { timeZone: "UTC", ...options }).format(toUTC(iso));

export const longDate = (iso) => formatDate(iso, { weekday: "long", day: "numeric", month: "long" });

/** "3 December", or "3 December 2025" once it's a different year. */
export const shortDate = (iso, today = todayISO()) =>
    formatDate(iso, { day: "numeric", month: "long", year: iso.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" });

/** "20:30" the way this reader writes times. */
export const formatTime = (time) => new Intl.DateTimeFormat(locale(), { timeZone: "UTC", hour: "numeric", minute: "2-digit" }).format(new Date(`2000-01-01T${time}Z`));

/** "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri". */
export function describeSchedule(schedule) {
    const key = schedule.join("");
    if (schedule.length === 7) return "Every day";
    if (key === "12345") return "Weekdays";
    if (key === "67") return "Weekends";
    if (schedule.length === 1) return `Every ${WEEKDAYS[schedule[0] - 1].long}`;
    return schedule.map((day) => WEEKDAYS[day - 1].short).join(", ");
}
