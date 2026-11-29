import { expect, test } from "@playwright/test"

for (const theme of ["light", "dark"] as const) {
    for (const width of [320, 1440]) {
        test(`confirmation, error and success in ${theme} at ${width}px`, async ({ page }, info) => {
            await page.setViewportSize({ width, height: 800 })
            await page.emulateMedia({ colorScheme: theme === "dark" ? "light" : "dark" })
            await page.addInitScript(t => localStorage.setItem("nezha-dashboard-theme", t), theme)
            let attempts = 0
            await page.route("**/api/v1/**", async route => {
                const path = new URL(route.request().url()).pathname
                if (route.request().method() === "DELETE") {
                    attempts++
                    return route.fulfill({json: {success: attempts > 1, error: "测试服务暂不可用"}})
                }
                const data = path === "/api/v1/setting" ? {config: {language: "zh-CN"}}
                    : path === "/api/v1/profile" ? {id: 1, username: "tester", role: 0}
                    : path === "/api/v1/api-tokens" && attempts < 2 ? [{id: 42, name: "示例令牌", scopes: []}] : []
                return route.fulfill({json: {success: true, data}})
            })
            await page.goto("/dashboard/settings/api-tokens")
            const revoke = page.getByRole("button", {name: "吊销", exact: true})
            const dialog = page.getByRole("alertdialog")
            const cancel = dialog.getByRole("button", {name: "取消"})
            const accept = dialog.getByRole("button", {name: "确认", exact: true})
            await revoke.click()
            await expect(cancel).toBeFocused()
            await expect(dialog).toHaveAttribute("data-feedback-tone", "danger")
            await expect(dialog.getByRole("heading")).toContainText("确认")
            await expect(dialog.locator(".feedback-badge svg")).toBeVisible()
            const bounds = await dialog.boundingBox()
            expect(bounds!.width).toBeLessThan(width)
            await dialog.screenshot({path: info.outputPath("confirm.png")})
            await page.keyboard.press("Escape")
            await expect(dialog).toHaveCount(0)
            await expect(revoke).toBeFocused()
            await revoke.click()
            await cancel.click()
            await expect(dialog).toHaveCount(0)
            expect(attempts).toBe(0)
            await revoke.click()
            await accept.click()
            const error = page.locator('[data-sonner-toast][data-type="error"]')
            await expect(error).toBeVisible()
            await expect(error.locator("[data-icon] svg")).toBeVisible()
            await expect(error).toContainText("错误")
            expect(attempts).toBe(1)
            await revoke.click()
            await accept.click()
            await expect(page.locator('[data-sonner-toast][data-type="success"]')).toContainText("已吊销")
            expect(attempts).toBe(2)
            await expect(page.locator("[data-sonner-toaster]")).toHaveAttribute("data-sonner-theme", theme)
        })
    }
}
