import { memo, type CSSProperties } from "react";
import type { SpeedDirection } from "./speed-color";

// Each lane starts and finishes at the same junctions, so paired strands can
// separate and rejoin without moving the rate label or its arrow.
const strands: Record<number, readonly string[]> = {
  2: ["M2 13 C24 13 29 13 42 10 S68 5 98 5"],
  3: [
    "M2 10 H24 C39 10 39 3 52 3 S73 10 85 10 H98",
    "M2 10 H24 C39 10 41 16 53 16 S74 10 85 10 H98",
  ],
  4: [
    "M2 10 C16 10 20 2 34 3 S52 17 66 15 S82 6 98 10",
    "M2 10 C16 10 20 17 34 16 S52 2 66 4 S82 14 98 10",
  ],
  5: [
    "M2 10 H14 C25 10 28 2 40 2 H58 C72 2 76 10 86 10 H98",
    "M2 10 H14 C26 10 29 17 40 17 H58 C72 17 76 10 86 10 H98",
    "M2 10 H34 C40 10 41 7 49 7 S60 12 67 12 S78 10 86 10 H98",
  ],
};

// Rasterize a tier's stationary paths once. Both directions reuse that mask;
// only the light packet moves, irrespective of the number of strands.
const patterns = Object.entries(strands).map(([tier, paths]) => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 20" preserveAspectRatio="none"><g fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round">' +
    paths.map((d) => '<path d="' + d + '"/>').join("") +
    "</g></svg>";
  return {
    tier: Number(tier),
    style: { "--nz-trace-mask": 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")' } as CSSProperties,
  };
});

export const RateTrace = memo(function RateTrace({
  level,
  direction,
  color,
}: {
  level: number;
  direction: SpeedDirection;
  color: boolean;
}) {
  return (
    <span
      className="nz-rate-trace"
      aria-hidden="true"
      data-direction={direction}
      data-color={color}
    >
      {patterns.map(({ tier, style }) => (
        <span key={tier} className="nz-trace-layer" data-tier={tier}
          data-active={tier === level || undefined} style={style}>
          <span className="nz-trace-art">
            <span className="nz-trace-lanes">
              <span className="nz-trace-light" />
            </span>
            {tier >= 3 && (
              <svg viewBox="0 0 100 20" preserveAspectRatio="none" focusable="false">
                <g transform={`translate(${direction === "up" ? 86 : 14} 10)`}>
                  <g className="nz-trace-junction">
                    <ellipse rx="12" ry="7" className="nz-trace-halo" />
                    <path d="M0 -8 Q1 -1.3 9 0 Q1 1.3 0 8 Q-1 1.3 -9 0 Q-1 -1.3 0 -8Z" />
                  </g>
                </g>
              </svg>
            )}
          </span>
        </span>
      ))}
    </span>
  );
});
