// A calendar file that repeats on the days a habit is due. The phone's own calendar then does the
// reminding, which works even when the app is closed.

import { addDays, todayISO, weekday } from "./dates";

const CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

const escape = (text) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Lines may be at most 75 bytes. Longer ones continue on the next line after a space. */
function fold(line) {
    const parts = [];
    let part = "";
    let bytes = 0;
    for (const character of line) {
        const size = new TextEncoder().encode(character).length;
        if (bytes + size > 74) {
            parts.push(part);
            part = "";
            bytes = 0;
        }
        part += character;
        bytes += size;
    }
    return [...parts, part].join("\r\n ");
}

/** @param time "HH:MM", in whatever time zone the person is in that day */
export function buildReminder({ id, name, schedule }, time, today = todayISO()) {
    let first = today;
    while (!schedule.includes(weekday(first))) first = addDays(first, 1);
    const repeat = schedule.length === 7 ? "FREQ=DAILY" : `FREQ=WEEKLY;BYDAY=${schedule.map((day) => CODES[day - 1]).join(",")}`;
    const start = `${first.replaceAll("-", "")}T${time.replace(":", "")}00`;
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");

    return (
        [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//HabitTracker//Reminders//EN",
            "BEGIN:VEVENT",
            `UID:habit-${id}@habittracker`,
            `DTSTAMP:${stamp}`,
            `DTSTART:${start}`,
            "DURATION:PT15M",
            `RRULE:${repeat}`,
            `SUMMARY:${escape(name)}`,
            "TRANSP:TRANSPARENT",
            "BEGIN:VALARM",
            "ACTION:DISPLAY",
            `DESCRIPTION:${escape(name)}`,
            "TRIGGER:PT0M",
            "END:VALARM",
            "END:VEVENT",
            "END:VCALENDAR",
        ]
            .map(fold)
            .join("\r\n") + "\r\n"
    );
}
