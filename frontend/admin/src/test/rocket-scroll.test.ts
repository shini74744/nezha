import { afterEach, expect, it, vi } from "vitest"
import { handleRocketContextMenu } from "@appearance/shared/rocket-scroll"

function menu(pointerType: string, button = 2, desktop = true) {
    vi.stubGlobal("matchMedia", () => ({ matches: desktop }))
    vi.stubGlobal("scrollTo", vi.fn())
    return { nativeEvent: { pointerType }, button, preventDefault: vi.fn() } as unknown as Parameters<typeof handleRocketContextMenu>[0]
}

afterEach(() => vi.unstubAllGlobals())

it("jumps to the bottom on a desktop right-click, including a scrolled admin panel", () => {
    const event = menu("mouse")
    const active = Object.assign(document.createElement("div"), { scrollTop: 25, scrollTo: vi.fn() })
    const untouched = Object.assign(document.createElement("div"), { scrollTo: vi.fn() })
    Object.defineProperty(active, "scrollHeight", { value: 900 })
    handleRocketContextMenu(event, () => [active, untouched])
    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(window.scrollTo).toHaveBeenCalledWith({ top: document.documentElement.scrollHeight, behavior: "instant" })
    expect(active.scrollTo).toHaveBeenCalledWith({ top: 900, behavior: "instant" })
    expect(untouched.scrollTo).not.toHaveBeenCalled()
})

it.each([
    ["touch", 2, true],
    ["pen", 2, true],
    ["mouse", 2, false],
    ["mouse", 0, true],
    ["", 0, true],
] as const)("leaves pointer %s, button %i, desktop %s alone", (pointer, button, desktop) => {
    const event = menu(pointer, button, desktop)
    handleRocketContextMenu(event)
    expect(event.preventDefault).not.toHaveBeenCalled()
    expect(window.scrollTo).not.toHaveBeenCalled()
})
