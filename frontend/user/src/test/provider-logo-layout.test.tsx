import { act, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ProviderLogo from "@/components/ProviderLogo";

it("measures every card before writing any logo positions, and drops an unmounted logo", async () => {
 const events: string[] = [];
 const rect = { x: 0, y: 0, top: 0, left: 0, right: 100, bottom: 60, width: 100, height: 60, toJSON() {} };
 const clientRects = vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([rect] as unknown as DOMRectList);
 const bounds = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
  if (this.hasAttribute("data-server-card")) events.push("read-" + this.id);
  return rect;
 });
 const set = CSSStyleDeclaration.prototype.setProperty;
 const write = vi.spyOn(CSSStyleDeclaration.prototype, "setProperty").mockImplementation(function (this: CSSStyleDeclaration, key, value, priority) {
  if (key === "--nz-logo-desktop-center") events.push("write");
  set.call(this, key, value, priority);
 });
 const cards = (ids: string[]) => ids.map(id => <article key={id} id={id} data-server-card><section><ProviderLogo value={{ logo: "/api/v1/logo/assets/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png" }} /><span data-server-name>{id}</span></section></article>);
 try {
  const view = render(<>{cards(["one","two","three"])}</>);
  view.rerender(<>{cards(["one","two"])}</>);
  await act(async () => { await Promise.resolve(); });
  expect(events.slice(0,4)).toEqual(["read-one","read-two","write","write"]);
  expect(events).not.toContain("read-three");
  view.unmount();
 } finally { write.mockRestore(); bounds.mockRestore(); clientRects.mockRestore(); }
});
