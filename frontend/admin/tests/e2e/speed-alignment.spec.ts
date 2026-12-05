import { expect, test } from "@playwright/test"
import fs from "node:fs"

import { createServer } from "../../../user/src/test/fixtures"

test.use({ baseURL: "https://127.0.0.1:18476", ignoreHTTPSErrors: true })
const definitions = JSON.parse(
    fs.readFileSync(new URL("../../../../appearance/defaults/manifest.json", import.meta.url), "utf8"),
)
const fontFile = process.env.E2E_SPEED_FONT_FILE
for (const width of [320, 390, 1366, 1920]) {
    for (const theme of ["light", "dark"]) {
        test("speed icon alignment " + width + " " + theme, async ({ page, baseURL }, testInfo) => {
            test.setTimeout(120000)
            expect(baseURL).toBe("https://127.0.0.1:18476")
            const config = {
                version: 1,
                enabled: true,
                features: Object.fromEntries(
                    definitions.map((d: any) => [
                        d.key,
                        { ...d.defaults, enabled: d.key === "speed" },
                    ]),
                ),
            }
            const errors: string[] = []
            page.on("pageerror", (e) => errors.push(e.message))
            const now = Date.now()
            const servers = [
                createServer({
                    id: 11,
                    name: "对齐测试节点",
                    last_active: new Date(now).toISOString(),
                    state: {
                        net_out_speed: (705 / 8) * 1048576,
                        net_in_speed: (712 / 8) * 1048576,
                    },
                }),
            ]
            await page.setViewportSize({ width, height: 900 })
            await page.addInitScript((value) => {
                for (const key of ["showMap", "showServices", "inline"])
                    localStorage.setItem(key, "0")
                localStorage.setItem("vite-ui-theme", value)
            }, theme)
            await page.routeWebSocket("**/api/v1/ws/server", (ws) => {
                const send = () => {
                    const stamp = Date.now()
                    servers[0].last_active = new Date(stamp).toISOString()
                    ws.send(JSON.stringify({ now: stamp, online: 1, servers }))
                }
                send()
                const timer = setInterval(send, 500)
                ws.onClose(() => clearInterval(timer))
            })
            await page.route("**/*", async (route) => {
                const url = new URL(route.request().url())
                if (fontFile && url.pathname === "/qa-speed-font.ttf")
                    return route.fulfill({
                        contentType: "font/ttf",
                        body: fs.readFileSync(fontFile),
                    })
                if (url.pathname === "/api/v1/setting")
                    return route.fulfill({
                        json: {
                            success: true,
                            data: {
                                config: {
                                    language: "zh-CN",
                                    site_name: "网络显示校验",
                                    custom_code: "",
                                    appearance_config: JSON.stringify(config),
                                },
                            },
                        },
                    })
                if (url.pathname === "/api/v1/profile")
                    return route.fulfill({ json: { success: false } })
                if (url.pathname.includes("/service"))
                    return route.fulfill({
                        json: { success: true, data: { services: {}, cycle_transfer_stats: {} } },
                    })
                if (url.pathname.startsWith("/api/"))
                    return route.fulfill({ json: { success: true, data: [] } })
                if (url.origin !== baseURL) return route.abort()
                return route.continue()
            })
            for (const scenario of [
                { name: "mbps", enabled: true, up: 705 / 8, down: 712 / 8, expected: "705Mbps" },
                // The reported case: scaled, bordered Gbps upload versus an unscaled idle download.
                { name: "gbps", enabled: true, up: 1.04 * 128, down: 0, expected: "1.04Gbps" },
                { name: "duplex", enabled: true, up: 2.02 * 128, down: 1.97 * 128, expected: "2.02Gbps" },
                {
                    name: "plain",
                    enabled: false,
                    up: 705 / 8,
                    down: 712 / 8,
                    expected: "88.13 MiB/s",
                },
            ]) {
                config.features.speed.enabled = scenario.enabled
                servers[0].state.net_out_speed = scenario.up * 1048576
                servers[0].state.net_in_speed = scenario.down * 1048576
                await page.goto("/", { waitUntil: "domcontentloaded" })
                const rates = page.locator(".nz-network-speed")
                await expect(rates).toHaveCount(2, { timeout: 30000 })
                await expect(rates.first()).toHaveText(scenario.expected)
                await expect(page.locator("html")).toHaveClass(new RegExp(theme))
                if (scenario.name === "gbps")
                    await expect(rates.first()).toHaveClass(/nz-overview-speed-5/)
                if (scenario.name === "duplex") {
                    await expect(rates.last()).toHaveText("1.97Gbps")
                    await expect(rates.last()).toHaveClass(/nz-overview-speed-5-dl/)
                }
                if (fontFile) {
                    await page.evaluate(async () => {
                        const face = new FontFace("QA Speed Font", "url(/qa-speed-font.ttf)", {
                            weight: "700",
                        })
                        document.fonts.add(await face.load())
                    })
                }
                await page.evaluate(() => document.fonts.ready)
                for (const font of [
                    "Inter",
                    "Arial",
                    "Georgia",
                    ...(fontFile ? ["QA Speed Font"] : []),
                ]) {
                    // Apply to both SVG and text, matching the real global custom-font rule.
                    await page.addStyleTag({
                        content:
                            ".nz-network-speed,.nz-network-speed *{font-family:" +
                            JSON.stringify(font) +
                            " !important}",
                    })
                    for (const rate of await rates.all()) {
                        await expect(rate).toHaveCSS("align-items", "center")
                        await expect(rate.locator("svg")).toHaveCSS("margin", "0px")
                        await expect(rate.locator("svg")).toHaveCSS("top", "auto")
                        await expect.poll(async () => rate.evaluate(el => {
                            const svg = el.querySelector("svg")!
                            const label = el.querySelector<HTMLElement>(".nz-rate-value")!
                            const digits = label.textContent!.match(/\d[\d.,]*/)?.[0]
                            if (!digits) throw new Error("Missing numeric speed")
                            const style = getComputedStyle(label)
                            const canvas = document.createElement("canvas").getContext("2d")!
                            canvas.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ")
                            const ink = canvas.measureText(digits)
                            const marker = document.createElement("i")
                            marker.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"
                            label.append(marker)
                            try {
                                const icon = svg.getBoundingClientRect()
                                const scale = icon.height / parseFloat(getComputedStyle(svg).height)
                                const digitCenter = marker.getBoundingClientRect().top
                                    + (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) * scale / 2
                                const badge = el.getBoundingClientRect()
                                const border = getComputedStyle(el)
                                if (parseFloat(border.borderTopWidth) > 0) {
                                    const fullInk = canvas.measureText(label.textContent ?? "")
                                    const top = marker.getBoundingClientRect().top
                                    if (top - fullInk.actualBoundingBoxAscent * scale < badge.top + parseFloat(border.borderTopWidth) * scale ||
                                        top + fullInk.actualBoundingBoxDescent * scale > badge.bottom - parseFloat(border.borderBottomWidth) * scale)
                                        throw new Error("Speed label exceeds its border")
                                }
                                return Math.abs(icon.top + icon.height / 2 - digitCenter)
                            } finally { marker.remove() }
                        }), { message: font + " printed digit center" }).toBeLessThan(0.55)
                    }
                    expect(
                        await page.evaluate(() => document.documentElement.scrollWidth),
                    ).toBeLessThanOrEqual(width)
                }
                await page.screenshot({
                    path: testInfo.outputPath(scenario.name + ".png"),
                    fullPage: true,
                })
                if (width >= 1366) {
                    const box = (await rates.first().boundingBox())!
                    await page.screenshot({
                        path: testInfo.outputPath(scenario.name + "-detail.png"),
                        clip: { x: box.x - 9, y: box.y - 8, width: 110, height: 34 },
                    })
                }
            }
            expect(errors).toEqual([])
        })
    }
}
