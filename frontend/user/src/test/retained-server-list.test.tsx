import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { RetainedServerList } from "@/components/RetainedServerList";
import { useHomeCardLive, useHomeListActive } from "@/context/home-list-active";

function Status() {
 const page = useHomeListActive();
 const live = useHomeCardLive();
 return <output>{String(page)} / {String(live)}</output>;
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("restores the mobile list first and cancels a deferred resume when leaving again", async () => {
 vi.useFakeTimers();
 vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
 const shell = (active: boolean) => <RetainedServerList active={active}><Status /></RetainedServerList>;
 const view = render(shell(true));
 expect(screen.getByText("true / true")).toBeInTheDocument();
 view.rerender(shell(false));
 expect(screen.getByText("false / false")).toBeInTheDocument();
 view.rerender(shell(true));
 expect(screen.getByText("true / false")).toBeInTheDocument();
 view.rerender(shell(false));
 await act(async () => { vi.advanceTimersByTime(64); });
 expect(screen.getByText("false / false")).toBeInTheDocument();
 view.rerender(shell(true));
 await act(async () => { vi.advanceTimersByTime(64); });
 expect(screen.getByText("true / true")).toBeInTheDocument();
});
