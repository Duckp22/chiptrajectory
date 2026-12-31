import { formatChips } from "./chips";
import type { SeriesPoint } from "./types";

const NS = "http://www.w3.org/2000/svg";

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export function renderChart(
  host: HTMLElement,
  points: SeriesPoint[],
  options: { title: string; empty: string; xLabel: string; sampleNote?: string },
): void {
  host.replaceChildren();
  const heading = document.createElement("h2");
  heading.textContent = options.title;
  host.append(heading);
  if (options.sampleNote) {
    const note = document.createElement("p");
    note.className = "sample-line";
    note.textContent = options.sampleNote;
    host.append(note);
  }

  if (points.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = options.empty;
    host.append(empty);
    return;
  }

  const width = 720;
  const height = 320;
  const pad = { l: 64, r: 18, t: 16, b: 46 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const maxHand = Math.max(...points.map((point) => point.hand), 1);
  const maxStack = Math.max(...points.map((point) => point.stack), 1);
  const yMax = Math.ceil(maxStack / 100) * 100 || 100;

  const x = (hand: number) => pad.l + ((hand - 1) / Math.max(maxHand - 1, 1)) * innerW;
  const y = (stack: number) => pad.t + innerH - (stack / yMax) * innerH;

  const svg = el("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": options.title,
  });

  for (let tick = 0; tick <= 4; tick += 1) {
    const stack = (yMax / 4) * tick;
    const yy = y(stack);
    svg.append(el("line", { x1: String(pad.l), x2: String(width - pad.r), y1: String(yy), y2: String(yy), class: "grid" }));
    const label = el("text", { x: String(pad.l - 8), y: String(yy + 4), class: "axis", "text-anchor": "end" });
    label.textContent = formatChips(stack);
    svg.append(label);
  }

  const xTicks = Math.min(maxHand, 8);
  for (let i = 0; i < xTicks; i += 1) {
    const hand = xTicks === 1 ? 1 : Math.round(1 + (i * (maxHand - 1)) / (xTicks - 1));
    const label = el("text", { x: String(x(hand)), y: String(height - 18), class: "axis", "text-anchor": "middle" });
    label.textContent = String(hand);
    svg.append(label);
  }

  const xCaption = el("text", { x: String(pad.l + innerW / 2), y: String(height - 4), class: "axis", "text-anchor": "middle" });
  xCaption.textContent = options.xLabel;
  svg.append(xCaption);

  const d = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(point.hand).toFixed(1)},${y(point.stack).toFixed(1)}`).join(" ");
  svg.append(el("path", { d, class: "curve" }));

  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;

  for (const point of points) {
    const dot = el("circle", {
      cx: String(x(point.hand)),
      cy: String(y(point.stack)),
      r: points.length > 30 ? "2.5" : "3.5",
      class: "dot",
    });
    dot.addEventListener("mouseenter", () => {
      tip.hidden = false;
      tip.textContent = `Hand ${point.hand}: ${formatChips(point.stack)} chips · ${point.samples.toLocaleString("en-GB")} tournament${point.samples === 1 ? "" : "s"}`;
    });
    dot.addEventListener("mouseleave", () => {
      tip.hidden = true;
    });
    svg.append(dot);
  }

  host.append(svg, tip);
}
