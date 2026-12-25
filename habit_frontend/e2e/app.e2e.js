import { devices, expect, test } from "@playwright/test";
import { createPhone, HERE, startStandIns, useAddress } from "./standins";

const PASSWORD = "a-good-password";

/** A new account with these habits, standing on the Today page. */
async function start(page, ...habits) {
    const email = `test-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
    await page.goto("/auth?tab=signup");
    await page.getByLabel("Your name").fill("Asha");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "What would you like to keep up?" })).toBeVisible();
    for (const habit of habits) await page.getByRole("button", { name: habit, exact: true }).click();
    await page.getByRole("button", { name: /^Create/ }).click();
    await expect(page.getByRole("button", { name: `${habits[0]}, not kept yet` })).toBeVisible();
    return email;
}

const signIn = async (page, email) => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
};
const mark = (page, habit) => page.getByRole("button", { name: `${habit}, not kept yet` }).click();
const expectKept = (page, habit) => expect(page.getByRole("button", { name: `${habit}, kept`, exact: true })).toBeVisible();
const openHabit = (page, habit) => page.getByRole("link", { name: habit }).click();

test("a day is still kept after signing out and in again", async ({ page }) => {
    const email = await start(page, "Read a book", "Walking");
    await mark(page, "Walking");
    await expectKept(page, "Walking");
    await expect(page.getByText("Triangulum, 1 of 7 stars")).toBeVisible();
    await expect(page.getByText("1 of 2 kept today.")).toBeVisible();

    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Account" }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Every day you keep lights a star" })).toBeVisible();

    await page.getByRole("link", { name: "Sign in" }).click();
    await signIn(page, email);
    await expectKept(page, "Walking");
});

test("a day that couldn't be saved is kept, and saved later", async ({ page }) => {
    await start(page, "Read a book");
    await page.route("**/api/logs/**", (route) => route.abort());
    await mark(page, "Read a book");
    await expect(page.getByText(/1 change isn't saved yet/)).toBeVisible();
    await page.reload();
    await expectKept(page, "Read a book");
    await expect(page.getByText(/1 change isn't saved yet/)).toBeVisible();

    await page.unroute("**/api/logs/**");
    // It also tries by itself, so the button may be gone before it can be pressed
    await page.getByRole("button", { name: "Try now" }).click({ timeout: 3_000 }).catch(() => {});
    await expect(page.getByText(/isn't saved yet/)).toBeHidden();
    await page.evaluate(() => localStorage.removeItem("habits")); // so what's shown can only come from the server
    await page.reload();
    await expectKept(page, "Read a book");
});

test("the session renews itself", async ({ page }) => {
    await start(page, "Read a book");
    await page.evaluate(() => localStorage.setItem("token", "worn.out.token"));
    await page.reload();
    await mark(page, "Read a book");
    await page.waitForLoadState("networkidle");
    await page.reload();
    await expectKept(page, "Read a book");
});

test("filling in the calendar finishes a constellation, and the next one starts", async ({ page }) => {
    await start(page, "Read a book");
    await openHabit(page, "Read a book");
    await expect(page.getByRole("heading", { name: "Read a book" })).toBeVisible();
    const longDate = (daysAgo) =>
        page.evaluate((ago) => {
            const day = new Date();
            day.setDate(day.getDate() - ago);
            return new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(day);
        }, daysAgo);
    for (const daysAgo of [0, 1, 2, 3, 4]) {
        const day = page.getByRole("button", { name: await longDate(daysAgo) });
        if (!(await day.isVisible())) await page.getByRole("button", { name: "The month before" }).click();
        await day.click();
    }
    await expect(page.getByRole("heading", { name: "Crux is formed" })).toBeVisible();

    await page.getByRole("link", { name: "Choose the next constellation" }).click();
    await page.getByRole("button", { name: "Start Triangulum" }).click();
    await expect(page.getByText("0 of 7 stars").first()).toBeVisible();
    await expect(page.getByText(/^Formed on/)).toBeVisible();
});

test("a habit can be written, changed and deleted", async ({ page }) => {
    await start(page, "Read a book");
    await page.getByRole("link", { name: "New habit" }).last().click();
    await page.getByLabel("What do you want to keep up?").fill("Gym");
    for (const day of ["Tuesday", "Thursday", "Saturday", "Sunday"]) await page.getByRole("button", { name: day }).click();
    await page.getByRole("button", { name: "Create habit" }).click();

    await openHabit(page, "Gym");
    await expect(page.getByText("Mon, Wed, Fri")).toBeVisible();
    await page.getByRole("button", { name: "Edit habit" }).click();
    await page.getByLabel("Note to yourself (optional)").fill("Legs on Friday");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Mon, Wed, Fri. Legs on Friday")).toBeVisible();

    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete habit" }).click();
    await expect(page.getByText("Gym was deleted.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Gym" })).toBeHidden();
});

test("a habit that's counted fills up, and a paused one waits", async ({ page }) => {
    await start(page, "Drink water", "Walking");
    for (const glasses of [0, 1, 2]) await page.getByRole("button", { name: `Drink water, not kept yet, ${glasses} of 8 glasses` }).click();
    await openHabit(page, "Drink water");
    await page.getByLabel("Done today").fill("8");
    await page.getByLabel("Done today").press("Enter");
    await expect(page.getByText("8 of 8 glasses")).toBeVisible();
    await expect(page.getByText("1 of 5 stars").first()).toBeVisible();

    await page.getByRole("link", { name: "Today", exact: true }).first().click();
    await openHabit(page, "Walking");
    await page.getByRole("button", { name: "Pause" }).click();
    await page.getByLabel("I don't know yet when it ends").check();
    await page.getByRole("dialog").getByRole("button", { name: "Pause", exact: true }).click();
    await expect(page.getByText("Your streak waits.")).toBeVisible();

    await page.waitForLoadState("networkidle");
    await page.evaluate(() => localStorage.removeItem("habits")); // so what's shown can only come from the server
    await page.goto("/dashboard");
    await expect(page.getByRole("button", { name: "Drink water, kept, 8 of 8 glasses" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Paused" })).toBeVisible();
    await page.getByRole("button", { name: "Start again" }).click();
    await expect(page.getByText("Walking is back.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Paused" })).toBeHidden();
});

test("nobody else can open a habit", async ({ page, browser }) => {
    await start(page, "Read a book");
    await openHabit(page, "Read a book");
    await expect(page.getByRole("heading", { name: "Read a book" })).toBeVisible();
    const address = page.url();

    const someoneElse = await (await browser.newContext()).newPage();
    await start(someoneElse, "Walking");
    await someoneElse.goto(address);
    await expect(someoneElse.getByRole("heading", { name: "That habit isn't here" })).toBeVisible();
});

test("the demo needs no account", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Look around first" }).first().click();
    await mark(page, "Read 20 pages");
    await expectKept(page, "Read 20 pages");
    await page.getByRole("link", { name: "Insights" }).click();
    await expect(page.getByRole("heading", { name: "Habit by habit" })).toBeVisible();
});

test.describe("without a connection @chrome", () => {
    test.use({ serviceWorkers: "allow" });

    test("the app opens, and saves the day once it's back", async ({ page, context }) => {
        await start(page, "Read a book");
        await page.evaluate(() => navigator.serviceWorker.ready);
        await page.reload();
        await expect(page.getByRole("button", { name: "Read a book, not kept yet" })).toBeVisible();

        await context.setOffline(true);
        await page.reload();
        await mark(page, "Read a book");
        await expect(page.getByText(/1 change isn't saved yet/)).toBeVisible();
        await context.setOffline(false);
        await expect(page.getByText(/isn't saved yet/)).toBeHidden({ timeout: 20_000 });
        await page.evaluate(() => localStorage.removeItem("habits"));
        await page.reload();
        await expectKept(page, "Read a book");
    });
});

test.describe("on an Android phone @chrome", () => {
    const { viewport, isMobile, hasTouch, userAgent, deviceScaleFactor } = devices["Pixel 7"];
    test.use({ viewport, isMobile, hasTouch, userAgent, deviceScaleFactor });

    test("the bar along the bottom goes everywhere, and nothing is wider than the screen", async ({ page }) => {
        await start(page, "Read a book");
        for (const [place, heading] of [["Sky", "Your sky"], ["Insights", "Insights"], ["New habit", "New habit"], ["Today", /day$/]]) {
            await page.getByRole("link", { name: place, exact: true }).tap();
            await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
            expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
            expect(await page.evaluate(() => window.innerWidth)).toBe(viewport.width);
        }
    });
});

test.describe("with stand-ins for the services on the internet", () => {
    test.skip(!HERE, "the server wasn't started with .github/stand-ins.yml");
    let standIns;
    test.beforeAll(() => {
        standIns = startStandIns();
    });
    test.afterAll(() => standIns.stop());

    test("someone who forgot their password gets back in, and other devices are signed out", async ({ page, browser }) => {
        const email = await start(page, "Walking");
        const phone = await (await browser.newContext()).newPage();
        await phone.goto("/auth");
        await phone.getByLabel("Email").fill(email);
        await phone.getByRole("link", { name: "Forgot your password?" }).click();
        await phone.getByRole("button", { name: "Send the link" }).click();
        await expect(phone.getByRole("heading", { name: "Look in your email" })).toBeVisible();

        const mail = JSON.parse(await standIns.next("/mail"));
        expect(mail.to).toBe(email);
        await phone.goto(mail.text.match(/http\S+/)[0]);
        await phone.getByLabel(/^New password/).fill("a-better-password");
        await phone.getByRole("button", { name: "Save and sign in" }).click();
        await mark(phone, "Walking");
        await expectKept(phone, "Walking");

        await page.evaluate(() => localStorage.setItem("token", "worn.out.token")); // which it would be after 15 minutes
        await page.reload();
        await expect(page.getByText(/You've been signed out/)).toBeVisible();
    });

    test.describe("a reminder @notifications", () => {
        test.use({ serviceWorkers: "allow", permissions: ["notifications"] });

        test("arrives at its time, and its button keeps the day", async ({ page, context }) => {
            test.setTimeout(150_000);
            const phone = createPhone();
            await context.addInitScript(useAddress, phone.subscription);
            await start(page, "Walking");
            await page.evaluate(() => navigator.serviceWorker.ready);

            const chrome = await context.newCDPSession(page);
            let registrationId;
            chrome.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
                registrationId = registrations[0]?.registrationId ?? registrationId;
            });
            await chrome.send("ServiceWorker.enable");
            /** From the server's message to what the service worker shows. */
            const receive = async () => {
                const data = phone.read(await standIns.next(phone.address));
                await chrome.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId, data });
                return JSON.parse(data);
            };
            /** Asked at the very moment one appears, Chrome takes it for closed and forgets it. So give it half a second. */
            const shown = async (tag) => {
                await page.waitForTimeout(500);
                return page.evaluate(async (only) => {
                    const notifications = await (await navigator.serviceWorker.ready).getNotifications({ tag: only });
                    return notifications.map(({ title, body, actions }) => [title, body, ...actions.map((action) => action.title)].join(" | "));
                }, tag);
            };

            await openHabit(page, "Walking");
            const inAMinute = await page.evaluate(() => new Date(Date.now() + 60_000).toTimeString().slice(0, 5));
            await page.getByLabel("Time", { exact: true }).fill(inAMinute);
            await page.getByRole("button", { name: "Remind me" }).click();
            await expect(page.getByText(/^You'll be reminded at/)).toBeVisible();
            await receive();
            expect(await shown("test")).toEqual(["Reminders are on | This is what they'll look like."]);

            await page.getByRole("link", { name: "Today", exact: true }).first().click();
            const { tag } = await receive(); // within a minute or so
            expect(await shown(tag)).toEqual(["Walking | Today is still open. | Done"]);

            // The button. Nobody but the browser itself can really press it, so the press is made up in the worker.
            await context.serviceWorkers()[0].evaluate(async (only) => {
                const [notification] = await self.registration.getNotifications({ tag: only });
                const press = new NotificationEvent("notificationclick", { notification, action: "keep" });
                press.waitUntil = () => {};
                self.dispatchEvent(press);
            }, tag);
            await expectKept(page, "Walking"); // in the open app, without touching it
            expect(await shown(tag)).toEqual(["Walking | Kept. Another star is lit."]);
            await expect.poll(() => shown(tag), { timeout: 10_000 }).toEqual([]);
        });
    });
});
