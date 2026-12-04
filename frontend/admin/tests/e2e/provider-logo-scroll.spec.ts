import { expect, test } from "@playwright/test";

const providers = Array.from({ length: 48 }, (_, index) => ({
    id: `provider-${index}`, kind: "provider", name: `Provider ${String(index + 1).padStart(2, "0")}`,
    logo: "", aliases: index === 2 ? "Juniper" : "", groupId: "", version: 1,
}));

for (const size of [
    { name: "desktop", width: 1024, height: 480, touch: false },
    { name: "phone", width: 390, height: 640, touch: true },
    { name: "landscape", width: 740, height: 350, touch: true },
]) {
    test.describe(size.name, () => {
        test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch });
        test("scrolls to and selects the last provider inside the server editor", async ({ page }) => {
            test.setTimeout(90000);
            const server = { id: 11, name: "Picker fixture", host: { version: "test" }, public_note: "{}", uuid: "fixture", user_id: 1 };
            await page.route("**/api/v1/**", async route => {
                const path = new URL(route.request().url()).pathname;
                const fixtures: Record<string, unknown> = {
                    "/api/v1/profile": { id: 1, username: "test", role: 0 },
                    "/api/v1/setting": { config: { language: "zh-CN" }, version: "test" },
                    "/api/v1/server": [server],
                    "/api/v1/logo/library": providers,
                };
                await route.fulfill({ json: { success: true, data: fixtures[path] ?? [] } });
            });
            await page.goto("/dashboard");
            await page.getByRole("row").filter({ hasText: server.name }).getByRole("button", { name: "编辑服务器", exact: true }).click();
            const dialog = page.getByRole("dialog").first();
            await dialog.getByRole("button", { name: "服务器厂商 Logo", exact: true }).click();
            const trigger = dialog.getByRole("combobox", { name: "选择服务器厂商", exact: true });
            await trigger.click();
            const list = page.locator("[data-carrier-picker-list]");
            const search = page.getByRole("combobox", { name: "搜索选择服务器厂商", exact: true });
            const last = page.getByRole("option", { name: providers[providers.length - 1].name, exact: true });
            await expect(last).toBeAttached();
            await expect(search).toBeInViewport();
            const box = (await list.boundingBox())!;
            expect(box.y).toBeGreaterThanOrEqual(0);
            expect(box.y + box.height).toBeLessThanOrEqual(size.height);
            expect(await list.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(0);
            const formScroll = await dialog.evaluate(el => el.scrollTop);
            const x = box.x + box.width / 2;
            if (size.touch) {
                const session = await page.context().newCDPSession(page);
                for (let i = 0; i < 28; i++) {
                    const end = await list.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop < 2);
                    if (end) break;
                    for (let step = 0; step <= 6; step++) {
                        const y = box.y + box.height * (0.85 - 0.7 * step / 6);
                        await session.send("Input.dispatchTouchEvent", { type: step ? "touchMove" : "touchStart", touchPoints: [{ x, y }] });
                    }
                    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
                }
                await session.detach();
            } else {
                await page.mouse.move(x, box.y + box.height / 2);
                await page.mouse.wheel(0, 4000);
            }
            await expect(last).toBeInViewport({ ratio: 0.9 });
            expect(await dialog.evaluate(el => el.scrollTop)).toBe(formScroll);
            await expect(search).toBeInViewport();
            if (size.touch) await last.tap();
            else await last.click();
            await expect(trigger).toHaveText(providers[providers.length - 1].name);
            await trigger.click();
            await search.fill("Juniper");
            await expect(page.getByRole("option")).toHaveCount(1);
            await search.press("Enter");
            await expect(trigger).toHaveText("Provider 03");
        });
    });
}
