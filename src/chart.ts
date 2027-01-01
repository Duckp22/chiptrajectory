import type { SeriesPoint } from "./types";

const NS = "http://www.w3.org/2000/svg";

export interface ChartSeries {
  key: "three" | "hu" | "three-cohort" | "hu-cohort";
  label: string;
  color: string;
  points: SeriesPoint[];
}

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

export function renderChart(
  host: HTMLElement,
  series: ChartSeries[],
  options: { title: string; empty: string; axisNote?: string },
): void {
  host.replaceChildren();
  const heading = document.createElement("h2");
  heading.className = "chart-title";
  heading.textContent = options.title;
  host.append(heading);
  if (options.axisNote) {
    const note = document.createElement("p");
    note.className = "axis-note";
    note.textContent = options.axisNote;
    host.append(note);
  }

  const visible = series.filter((item) => item.points.length > 0);
  if (visible.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = options.empty;
    host.append(empty);
    return;
  }

  const width = 860;
  const height = 460;
  const pad = { l: 58, r: 22, t: 36, b: 62 };
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const allPoints = visible.flatMap((item) => item.points);
  const maxHand = Math.max(...allPoints.map((point) => point.hand), 1);
  const maxStack = Math.max(...allPoints.map((point) => point.stack), 1);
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
    label.textContent = String(Math.round(stack));
    svg.append(label);
  }

  const xTicks = Math.min(maxHand, 8);
  for (let i = 0; i < xTicks; i += 1) {
    const hand = xTicks === 1 ? 1 : Math.round(1 + (i * (maxHand - 1)) / (xTicks - 1));
    const label = el("text", { x: String(x(hand)), y: String(height - 28), class: "axis", "text-anchor": "middle" });
    label.textContent = String(hand);
    svg.append(label);
  }

  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;

  for (const item of visible) {
    const ordered = [...item.points].sort((a, b) => a.hand - b.hand);
    const d = ordered
      .map((point, index) => `${index === 0 ? "M" : "L"}${x(point.hand).toFixed(1)},${y(point.stack).toFixed(1)}`)
      .join(" ");
    svg.append(el("path", { d, fill: "none", stroke: item.color, "stroke-width": "2.4" }));

    for (const point of ordered) {
      const cx = x(point.hand);
      const cy = y(point.stack);
      const dot = el("circle", {
        cx: String(cx),
        cy: String(cy),
        r: ordered.length > 28 ? "2.6" : "3.6",
        fill: item.color,
        "data-series": item.key,
        "data-hand": String(point.hand),
        "data-stack": String(point.stack),
        "data-samples": String(point.samples),
      });
      dot.addEventListener("mouseenter", () => {
        tip.hidden = false;
        const handName =
          item.key === "hu" || item.key === "hu-cohort"
            ? `${item.key === "hu-cohort" ? "HU cohort" : "HU"} hand`
            : `${item.key === "three-cohort" ? "3H cohort" : "3H"} tournament hand`;
        tip.textContent = `${handName} ${point.hand}: ${Math.round(point.stack)} · ${point.samples.toLocaleString("en-GB")} tournament${point.samples === 1 ? "" : "s"}`;
      });
      dot.addEventListener("mouseleave", () => {
        tip.hidden = true;
      });
      svg.append(dot);

      const below = item.key === "three" || item.key === "hu";
      const label = el("text", {
        x: String(cx),
        y: String(below ? Math.min(height - pad.b + 2, cy + 13) : Math.max(11, cy - 8)),
        class: "point-label",
        fill: item.color,
        "text-anchor": "middle",
      });
      label.textContent = String(Math.round(point.stack));
      svg.append(label);
    }
  }

  const legendY = height - 12;
  let legendX = pad.l;
  for (const item of series) {
    svg.append(el("rect", { x: String(legendX), y: String(legendY - 8), width: "10", height: "10", rx: "2", fill: item.color }));
    const legend = el("text", { x: String(legendX + 14), y: String(legendY + 1), class: "legend" });
    legend.textContent = item.label;
    svg.append(legend);
    legendX += Math.max(52, item.label.length * 7 + 24);
  }

  host.append(svg, tip);
}
