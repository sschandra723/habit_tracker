import { amountOn, isKept } from "./days";

/** Save something as a file on the person's device. */
export function download(filename, content, type) {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A name that's safe on every system, in whatever alphabet it was typed. */
export const fileName = (text) => text.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "habit";

/** Spreadsheets run cells that start with these as formulas, so a quote is put in front. */
const cell = (value) => {
    const text = /^[=+\-@\t\r]/.test(String(value)) ? `'${value}` : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** One row per day kept, newest first. With habits that are counted, also the days on the way, and how much was done. */
export function daysAsCSV(habits) {
    const counted = habits.some((habit) => habit.target);
    const rows = habits.flatMap((habit) =>
        [...new Set([...habit.completedDates, ...(habit.target ? Object.keys(habit.amounts) : [])])].map((date) =>
            counted ? [date, habit.name, isKept(habit, date) ? "Yes" : "No", habit.target ? amountOn(habit, date) : "", habit.unit ?? ""] : [date, habit.name],
        ),
    );
    rows.sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : a[1].localeCompare(b[1])));
    return [counted ? ["Date", "Habit", "Kept", "Amount", "Unit"] : ["Date", "Habit"], ...rows].map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
