import "./style.css";
import { renderChart } from "./chart";
import { formatChips } from "./chips";
import { collectUploads, parseTexts, type NamedText } from "./load";
import { averageSeries, singleSeries } from "./model";
import type { LoadResult } from "./types";

const SAMPLE_FILES = [
  "/fixtures/ipoker/twister-win.xml",
  "/fixtures/ipoker/twister-hu-loss.xml",
  "/fixtures/pokerstars/spin-win.txt",
  "/fixtures/pokerstars/spin-hu-loss.txt",
  "/fixtures/skip/cash-hand.txt",
  "/fixtures/skip/broken.xml",
];

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Missing app root");

app.innerHTML = `
  <main>
    <h1>Chip Trajectory</h1>
    <p class="lede">Hero stack at the start of each Spin or Twister hand. Files stay in this browser.</p>
    <section class="drop" id="drop">
      <strong>Drop hand histories, a zip, or a folder</strong>
      <span>iPoker XML and PokerStars text are detected automatically.</span>
      <div class="actions">
        <label class="file-btn">Choose files<input id="files" type="file" multiple accept=".xml,.txt,.log,.zip,text/xml,text/plain,application/zip" /></label>
        <label class="file-btn secondary">Choose folder<input id="folder" type="file" multiple webkitdirectory /></label>
        <button type="button" id="samples">Load sample fixtures</button>
      </div>
    </section>
    <div class="hero-row">
      <label>Screen name, if the history does not name the hero
        <input id="screen" type="text" autocomplete="off" placeholder="Used when nickname or Dealt to is missing" />
      </label>
      <label>Tournament
        <select id="tournament"><option value="all">Average of loaded tournaments</option></select>
      </label>
    </div>
    <section class="stats" id="stats" hidden></section>
    <section class="charts">
      <article class="chart" id="tourney-chart"></article>
      <article class="chart hu" id="hu-chart"></article>
    </section>
    <section class="messages" id="messages"></section>
    <footer>Tournament graph: hand 1, hand 2, … with the hero stack at the start of that hand. Heads-up is counted separately from the first hand dealt with two players left.</footer>
  </main>
`;

const drop = document.querySelector<HTMLElement>("#drop")!;
const stats = document.querySelector<HTMLElement>("#stats")!;
const messages = document.querySelector<HTMLElement>("#messages")!;
const tournamentSelect = document.querySelector<HTMLSelectElement>("#tournament")!;
const screenInput = document.querySelector<HTMLInputElement>("#screen")!;
const tourneyChart = document.querySelector<HTMLElement>("#tourney-chart")!;
const huChart = document.querySelector<HTMLElement>("#hu-chart")!;

let loadedTexts: NamedText[] = [];
let loadedSkipped: LoadResult["skipped"] = [];
let result: LoadResult | null = null;

function setStat(label: string, value: string): string {
  return `<div class="stat"><b>${value}</b><span>${label}</span></div>`;
}

function count(value: number): string {
  return value.toLocaleString("en-GB");
}

function render(): void {
  if (!result) {
    stats.hidden = true;
    renderChart(tourneyChart, [], {
      title: "Tournament chip trajectory",
      empty: "Load histories to see the average hero stack by hand.",
      xLabel: "Hand number in the tournament",
    });
    renderChart(huChart, [], {
      title: "Heads-up chip trajectory",
      empty: "Heads-up hands are graphed separately once two players remain.",
      xLabel: "Heads-up hand number",
    });
    messages.replaceChildren();
    return;
  }

  const selected = tournamentSelect.value;
  const tournament = result.tournaments.find((item) => item.id === selected);
  const tourneyPoints = tournament
    ? singleSeries(tournament.stacks)
    : averageSeries(result.tournaments.map((item) => item.stacks));
  const huPoints = tournament
    ? singleSeries(tournament.huStacks)
    : averageSeries(result.tournaments.map((item) => item.huStacks));

  stats.hidden = false;
  stats.innerHTML = [
    setStat("Tournaments", count(result.tournaments.length)),
    setStat("Hands", count(result.handCount)),
    setStat("Heads-up tournaments", count(result.huTournamentCount)),
    setStat("Heads-up hands", count(result.huHandCount)),
    setStat("Skipped files", count(result.skipped.length)),
    setStat("Hero", result.heroes.join(", ") || "—"),
  ].join("");

  renderChart(tourneyChart, tourneyPoints, {
    title: tournament ? `${tournament.name} · ${tournament.hero}` : "Average hero stack by tournament hand",
    empty: "No tournament hands in this view.",
    xLabel: "Hand number in the tournament",
  });
  renderChart(huChart, huPoints, {
    title: tournament ? "This tournament, heads-up only" : "Average hero stack from heads-up hand 1",
    empty: tournament ? "This tournament has no heads-up hand." : "No heads-up hands in the loaded tournaments.",
    xLabel: "Heads-up hand number",
  });

  const tourneyFirst = tourneyPoints[0];
  const huFirst = huPoints[0];
  messages.replaceChildren();
  const summary = document.createElement("p");
  summary.id = "curve-summary";
  summary.textContent = [
    tourneyFirst ? `Tournament hand 1 starts at ${formatChips(tourneyFirst.stack)}.` : "",
    huFirst ? `Heads-up hand 1 starts at ${formatChips(huFirst.stack)} across ${count(huFirst.samples)} tournament${huFirst.samples === 1 ? "" : "s"}.` : "No heads-up curve.",
  ].filter(Boolean).join(" ");
  messages.append(summary);

  if (result.notes.length) {
    const list = document.createElement("ul");
    list.className = "note";
    for (const note of result.notes) {
      const item = document.createElement("li");
      item.textContent = note;
      list.append(item);
    }
    messages.append(list);
  }
  if (result.skipped.length) {
    const heading = document.createElement("p");
    heading.className = "skip";
    heading.textContent = "Skipped files";
    const list = document.createElement("ul");
    list.className = "skip";
    list.id = "skipped";
    for (const skip of result.skipped) {
      const item = document.createElement("li");
      item.textContent = `${skip.name}: ${skip.reason}`;
      list.append(item);
    }
    messages.append(heading, list);
  }
}

function refreshSelect(): void {
  const current = tournamentSelect.value;
  tournamentSelect.replaceChildren();
  const all = document.createElement("option");
  all.value = "all";
  all.textContent = "Average of loaded tournaments";
  tournamentSelect.append(all);
  for (const tournament of result?.tournaments ?? []) {
    const option = document.createElement("option");
    option.value = tournament.id;
    const when = tournament.hands[0]?.startedAt
      ? new Date(tournament.hands[0].startedAt).toISOString().slice(0, 16).replace("T", " ")
      : "";
    option.textContent = `${tournament.site === "ipoker" ? "iPoker" : "PokerStars"} ${tournament.name} · ${tournament.id.split(":")[1]} · ${tournament.stacks.length} hands${when ? ` · ${when}` : ""}`;
    tournamentSelect.append(option);
  }
  if ([...tournamentSelect.options].some((option) => option.value === current)) {
    tournamentSelect.value = current;
  }
}

function reparse(): void {
  result = parseTexts(loadedTexts, screenInput.value, loadedSkipped);
  refreshSelect();
  render();
}

async function ingest(files: File[]): Promise<void> {
  if (files.length === 0) return;
  messages.textContent = "Reading files…";
  const collected = await collectUploads(files);
  loadedTexts = collected.texts;
  loadedSkipped = collected.skipped;
  reparse();
}

async function loadSamples(): Promise<void> {
  const files: File[] = [];
  for (const path of SAMPLE_FILES) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Could not load ${path}`);
    const blob = await response.blob();
    files.push(new File([blob], path.split("/").pop() || path));
  }
  await ingest(files);
}

document.querySelector<HTMLInputElement>("#files")!.addEventListener("change", (event) => {
  const input = event.currentTarget as HTMLInputElement;
  void ingest([...(input.files ?? [])]);
});
document.querySelector<HTMLInputElement>("#folder")!.addEventListener("change", (event) => {
  const input = event.currentTarget as HTMLInputElement;
  void ingest([...(input.files ?? [])]);
});
document.querySelector("#samples")!.addEventListener("click", () => {
  void loadSamples();
});
tournamentSelect.addEventListener("change", () => render());
screenInput.addEventListener("change", () => {
  if (loadedTexts.length) reparse();
});

drop.addEventListener("dragover", (event) => {
  event.preventDefault();
  drop.classList.add("over");
});
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("over");
  const transfer = event.dataTransfer;
  if (!transfer) return;
  void readDrop(transfer).then((files) => ingest(files));
});

async function readDrop(transfer: DataTransfer): Promise<File[]> {
  const items = [...transfer.items];
  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry));
  if (entries.length === 0) return [...transfer.files];
  const files: File[] = [];
  for (const entry of entries) await walkEntry(entry, files);
  return files;
}

async function walkEntry(entry: FileSystemEntry, files: File[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      (entry as FileSystemFileEntry).file(resolve, reject);
    });
    files.push(file);
    return;
  }
  if (!entry.isDirectory) return;
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const children = await new Promise<FileSystemEntry[]>((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    const read = () => {
      reader.readEntries((batch) => {
        if (batch.length === 0) resolve(all);
        else {
          all.push(...batch);
          read();
        }
      }, reject);
    };
    read();
  });
  for (const child of children) await walkEntry(child, files);
}

render();
