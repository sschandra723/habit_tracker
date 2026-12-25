import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import { createOutbox, withDay } from "./outbox";

const DAY = "2026-12-25";
const habit = { id: 7, name: "Read", completedDates: ["2026-12-24"] };

let send;
let onRefused;
let onChange;
const open = () => createOutbox({ storeAs: "unsavedDays", send, onRefused, onChange });

/** A request that stays open until the test answers it. */
const pending = () => {
    let settle;
    const promise = new Promise((resolve, reject) => (settle = { resolve, reject }));
    return { promise, ...settle };
};

beforeEach(() => {
    vi.useFakeTimers();
    send = vi.fn(async () => {});
    onRefused = vi.fn();
    onChange = vi.fn();
});

describe("unsaved days", () => {
    it("are sent straight away and then forgotten", async () => {
        const box = open();
        box.add(7, DAY, true);
        await vi.runAllTimersAsync();
        expect(send).toHaveBeenCalledWith({ habitId: 7, date: DAY, kept: true });
        expect(box.size()).toBe(0);
        expect(localStorage.getItem("unsavedDays")).toBeNull();
    });

    it("are kept and retried when the server can't be reached", async () => {
        send.mockRejectedValueOnce(new ApiError("No answer"));
        const box = open();
        box.add(7, DAY, true);
        await vi.advanceTimersByTimeAsync(0);
        expect(box.size()).toBe(1);
        expect(onChange).toHaveBeenLastCalledWith(1, true);
        expect(onRefused).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(15_000);
        expect(send).toHaveBeenCalledTimes(2);
        expect(box.size()).toBe(0);
        expect(onChange).toHaveBeenLastCalledWith(0, false);
    });

    it("stay stored, untouched, when the outbox is closed while one is being sent", async () => {
        const request = pending();
        send.mockReturnValueOnce(request.promise);
        const box = open();
        box.add(7, DAY, true);
        box.close();
        localStorage.setItem("unsavedDays", "someone else's");
        onChange.mockClear();
        request.resolve();
        await vi.runAllTimersAsync();
        expect(localStorage.getItem("unsavedDays")).toBe("someone else's");
        expect(onChange).not.toHaveBeenCalled();
        expect(send).toHaveBeenCalledOnce();
    });

    it("survive closing the page", async () => {
        send.mockRejectedValue(new ApiError("No answer"));
        open().add(7, DAY, true);
        await vi.advanceTimersByTimeAsync(0);

        const reopened = open();
        expect(reopened.applyTo([habit], Date.now())[0].completedDates).toEqual(["2026-12-24", DAY]);
        send.mockResolvedValue();
        await reopened.flush();
        expect(send).toHaveBeenLastCalledWith({ habitId: 7, date: DAY, kept: true });
    });

    it("end up as last chosen when someone changes their mind mid-request", async () => {
        const first = pending();
        send.mockReturnValueOnce(first.promise);
        const box = open();
        box.add(7, DAY, true);
        box.add(7, DAY, false);
        first.resolve();
        await vi.runAllTimersAsync();
        expect(send.mock.calls.map(([entry]) => entry.kept)).toEqual([true, false]);
        expect(box.size()).toBe(0);
    });

    it("are given back when the server refuses them", async () => {
        const refusal = new ApiError("Habit not found", { status: 404 });
        send.mockRejectedValueOnce(refusal);
        const box = open();
        box.add(7, DAY, true);
        await vi.runAllTimersAsync();
        expect(onRefused).toHaveBeenCalledWith({ habitId: 7, date: DAY, kept: true }, refusal);
        expect(box.size()).toBe(0);
    });

    it("aren't undone by a list the server made just before they were saved", async () => {
        const box = open();
        const askedAt = Date.now();
        box.add(7, DAY, true);
        await vi.runAllTimersAsync();
        expect(box.size()).toBe(0);
        expect(box.applyTo([habit], askedAt)[0].completedDates).toContain(DAY);
        expect(box.applyTo([habit], Date.now() + 1)[0].completedDates).not.toContain(DAY);
    });

    it("stay out of storage when asked to", async () => {
        send.mockRejectedValue(new ApiError("No answer"));
        createOutbox({ storeAs: null, send, onRefused, onChange }).add(7, DAY, true);
        await vi.advanceTimersByTimeAsync(0);
        expect(localStorage).toHaveLength(0);
    });

    it("carry how much was done for a habit that's counted, and only the last of it", async () => {
        const request = pending();
        send.mockReturnValueOnce(request.promise);
        const box = open();
        const water = { id: 7, target: 8, completedDates: [], amounts: {} };
        box.add(7, DAY, false, 1);
        box.add(7, DAY, false, 2);
        box.add(7, DAY, false, 3);
        expect(box.applyTo([water], Date.now())[0].amounts).toEqual({ [DAY]: 3 });
        request.resolve();
        await vi.runAllTimersAsync();
        expect(send.mock.calls.map(([entry]) => entry.amount)).toEqual([1, 3]);
    });

    it("don't hold up the others when one is refused", async () => {
        send.mockRejectedValueOnce(new ApiError("Habit not found", { status: 404 }));
        const box = open();
        box.add(7, DAY, true);
        box.add(8, DAY, true);
        await vi.runAllTimersAsync();
        expect(send).toHaveBeenLastCalledWith({ habitId: 8, date: DAY, kept: true });
        expect(box.size()).toBe(0);
    });
});

describe("withDay", () => {
    it("adds and removes a day without repeats", () => {
        expect(withDay(habit, DAY, true).completedDates).toEqual(["2026-12-24", DAY]);
        expect(withDay(withDay(habit, DAY, true), DAY, true).completedDates).toEqual(["2026-12-24", DAY]);
        expect(withDay(habit, "2026-12-24", false).completedDates).toEqual([]);
    });

    it("keeps count for habits that are counted", () => {
        const water = { ...habit, target: 8, amounts: { "2026-12-24": 8 } };
        expect(withDay(water, DAY, false, 3)).toMatchObject({ completedDates: ["2026-12-24"], amounts: { "2026-12-24": 8, [DAY]: 3 } });
        expect(withDay(water, DAY, true).amounts[DAY]).toBe(8); // marked in the calendar
        expect(withDay(water, "2026-12-24", false, 0)).toMatchObject({ completedDates: [], amounts: {} });
    });
});
