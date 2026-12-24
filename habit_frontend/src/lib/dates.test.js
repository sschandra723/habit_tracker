import { describe, expect, it } from "vitest";
import { addDays, daysBetween, describeSchedule, lastDays, toISODate, weekday } from "./dates";

describe("dates", () => {
    it("uses the local calendar date, not the UTC one", () => {
        // Half past midnight on Christmas Day, whatever time zone this runs in
        expect(toISODate(new Date(2026, 11, 25, 0, 30))).toBe("2026-12-25");
        expect(toISODate(new Date(2026, 11, 25, 23, 59))).toBe("2026-12-25");
    });

    it("steps over months, years and leap days", () => {
        expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
        expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
        expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
        expect(daysBetween("2026-12-25", "2027-01-01")).toBe(7);
    });

    it("numbers weekdays from Monday, like the server", () => {
        expect(weekday("2026-12-21")).toBe(1);
        expect(weekday("2026-12-25")).toBe(5);
        expect(weekday("2026-12-27")).toBe(7);
    });

    it("lists the last few days oldest first", () => {
        expect(lastDays(3, "2027-01-01")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    });

    it("puts schedules into words", () => {
        expect(describeSchedule([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
        expect(describeSchedule([1, 2, 3, 4, 5])).toBe("Weekdays");
        expect(describeSchedule([6, 7])).toBe("Weekends");
        expect(describeSchedule([7])).toBe("Every Sunday");
        expect(describeSchedule([1, 3, 5])).toBe("Mon, Wed, Fri");
    });
});
