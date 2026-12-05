import { useLayoutEffect, useRef } from "react";

const totalLabels = "[data-network-direction]";
const rateLabels = ".nz-network-speed > svg, .nz-network-speed > .nz-rate-value";

// Commit the final type size once. Interpolate only the painted glyphs and
// arrows, so live updates never trigger a per-frame grid measurement.
export function useNetworkTypeMotion(
  enabled: boolean,
  totalFont: number,
  rateFont: number,
) {
  const ref = useRef<HTMLDivElement>(null);
  const running = useRef(new Map<Element, Animation>());
  useLayoutEffect(() => {
    const animations = running.current;
    const cancel = () => {
      for (const a of animations.values()) a.cancel();
      animations.clear();
    };
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      if (media?.matches) cancel();
    };
    media?.addEventListener?.("change", onChange);
    return () => {
      media?.removeEventListener?.("change", onChange);
      cancel();
    };
  }, []);
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    const animations = running.current;
    if (!enabled) {
      for (const a of animations.values()) a.cancel();
      animations.clear();
      card.style.removeProperty("--edit-tfont");
      card.style.removeProperty("--edit-rfont");
      return;
    }
    const previousTotal = card.style.getPropertyValue("--edit-tfont");
    const previousRate = card.style.getPropertyValue("--edit-rfont");
    const nextTotal = totalFont + "px";
    const nextRate = rateFont + "px";
    const selectors = [];
    if (previousTotal && previousTotal !== nextTotal) selectors.push(totalLabels);
    if (previousRate && previousRate !== nextRate) selectors.push(rateLabels);
    const canMove = selectors.length > 0 && typeof card.animate === "function" &&
      !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const elements = canMove
      ? Array.from(card.querySelectorAll<HTMLElement | SVGSVGElement>(selectors.join(",")))
      : [];
    const before = elements.map((el) => el.getBoundingClientRect());
    for (const el of elements) {
      animations.get(el)?.cancel();
      animations.delete(el);
    }
    if (previousTotal !== nextTotal) card.style.setProperty("--edit-tfont", nextTotal);
    if (previousRate !== nextRate) card.style.setProperty("--edit-rfont", nextRate);
    if (elements.length === 0) return;
    const after = elements.map((el) => el.getBoundingClientRect());
    // DOMRects are viewport pixels. A scaled speed row needs local pixel offsets.
    const row = previousRate !== nextRate ? card.querySelector<HTMLElement>("[data-re-rates]") : null;
    const rowScale = row ? parseFloat(getComputedStyle(row).scale) || 1 : 1;
    elements.forEach((el, index) => {
      const a = before[index],
        b = after[index];
      if (!a.width || !b.width) return;
      const dx = (a.left - b.left) / (row?.contains(el) ? rowScale : 1);
      const ratio = a.width / b.width;
      if (Math.abs(dx) < 0.05 && Math.abs(ratio - 1) < 0.001) return;
      const motion = el.animate(
        [
          { transform: `translateX(${dx}px) scale(${ratio})` },
          { transform: "none" },
        ],
        { duration: 220, easing: "ease-out" },
      );
      animations.set(el, motion);
      motion.onfinish = () => {
        if (animations.get(el) === motion) animations.delete(el);
      };
    });
  }, [enabled, totalFont, rateFont]);
  return ref;
}
