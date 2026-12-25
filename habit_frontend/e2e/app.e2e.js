import { devices, expect, test } from "@playwright/test";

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
