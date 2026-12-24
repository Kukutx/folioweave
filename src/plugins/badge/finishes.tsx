import type { Metal } from "./lanyard/looks";

/* The small badge's metals, drawn: close to the open one's. */

type Stops = readonly (readonly [number, string])[];
type Tone = { sleeve: Stops; metal: Stops };

const dark: Tone = {
  sleeve: [
    [0, "#5c5c60"],
    [0.2, "#3d3d41"],
    [0.52, "#29292c"],
    [0.82, "#1b1b1e"],
    [1, "#111113"],
  ],
  metal: [
    [0, "#606166"],
    [0.35, "#37383c"],
    [0.7, "#1e1f22"],
    [1, "#48494e"],
  ],
};

export const FINISHES: Record<Metal, Tone> = {
  silver: {
    sleeve: [
      [0, "#dcdcd6"],
      [0.12, "#f3f3ef"],
      [0.32, "#d6d5d1"],
      [0.62, "#a6a5a1"],
      [0.86, "#72736e"],
      [1, "#5a5b57"],
    ],
    metal: [
      [0, "#a4a7ac"],
      [0.35, "#6d7076"],
      [0.7, "#45474c"],
      [1, "#7b7e84"],
    ],
  },
  gold: {
    sleeve: [
      [0, "#fff4d2"],
      [0.2, "#eed592"],
      [0.52, "#caa55a"],
      [0.82, "#957330"],
      [1, "#6c5121"],
    ],
    metal: [
      [0, "#ead190"],
      [0.35, "#b99441"],
      [0.7, "#85662b"],
      [1, "#c4a259"],
    ],
  },
  rose: {
    sleeve: [
      [0, "#ffe9e0"],
      [0.5, "#d19a86"],
      [1, "#74483c"],
    ],
    metal: [
      [0, "#eec3b4"],
      [0.7, "#8a5749"],
      [1, "#c99381"],
    ],
  },
  graphite: dark,
  black: dark,
  white: {
    sleeve: [
      [0, "#ffffff"],
      [1, "#d5cfc6"],
    ],
    metal: [
      [0, "#ffffff"],
      [1, "#c6bfb4"],
    ],
  },
};

export function Gradient({ id, stops }: { id: string; stops: Stops }) {
  return (
    <linearGradient id={id} x1={0} x2={1} y1={0} y2={0}>
      {stops.map(([offset, color]) => (
        <stop key={offset} offset={offset} stopColor={color} />
      ))}
    </linearGradient>
  );
}
