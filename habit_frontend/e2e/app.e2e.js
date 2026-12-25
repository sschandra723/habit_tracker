import { test } from "@playwright/test";
test.use({ serviceWorkers: "allow", permissions: ["notifications"] });
test.setTimeout(400_000);
for (const waits of [[5, 35, 50], [50, 20], [62]])
    test(`look ${waits} @notifications`, async ({ page, context, browser }) => {
        const log = [`Chrome ${browser.version()}`];
        const t0 = Date.now();
        const at = (text) => log.push(`${((Date.now() - t0) / 1000).toFixed(1)} ${text}`);
        await page.goto("/demo");
        await page.evaluate(() => navigator.serviceWorker.ready);
        const cdp = await context.newCDPSession(page);
        let id;
        cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
            at(`registrations ${JSON.stringify(registrations)}`);
            id = registrations[0]?.registrationId ?? id;
        });
        cdp.on("ServiceWorker.workerVersionUpdated", ({ versions }) => versions.forEach((v) => at(`version ${v.versionId} ${v.runningStatus}/${v.status}`)));
        cdp.on("ServiceWorker.workerErrorReported", (e) => at(`ERROR ${JSON.stringify(e.errorMessage)}`));
        context.on("serviceworker", (w) => at(`playwright sees a worker ${w.url()}`));
        await cdp.send("ServiceWorker.enable");
        await page.waitForTimeout(500);
        const shown = (tag) => page.evaluate(async (only) => (await (await navigator.serviceWorker.ready).getNotifications(only ? { tag: only } : {})).map((n) => n.tag), tag);
        const deliver = async (tag) => {
            at(`deliver ${tag} to ${id}; now shown: ${await shown()}`);
            const from = Date.now();
            const answer = await cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId: id, data: JSON.stringify({ title: "T", body: "B", tag, url: "/", keepLabel: "Done" }) }).catch((e) => e.message);
            while (Date.now() - from < 20_000) {
                if ((await shown(tag)).length) return at(`${tag} shown after ${Date.now() - from} ms, answer ${JSON.stringify(answer)}`);
                await page.waitForTimeout(50);
            }
            at(`${tag} NEVER shown, answer ${JSON.stringify(answer)}`);
        };
        await deliver("start");
        for (const wait of waits) {
            await page.waitForTimeout(wait * 1000);
            await deliver(`after-${wait}`);
        }
        console.log(log.join("\n"));
    });
