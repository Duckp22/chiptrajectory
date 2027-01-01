import "./style.css";
import { renderChart } from "./chart";
import { formatAverage, formatSignedChips } from "./chips";
import { collectUploads, parseTexts, rememberRelativePath, type NamedText } from "./load";
import {
  averagePlottedChange,
  averageSeries,
  filterByMinSamples,
  filterMovement,
  headsUpCohortSeries,
  headsUpMovement,
  threeHandedCohortSeries,
  threeHandedMovement,
  singleSeries,
  singleStreetSeries,
  streetSeries,
  tournamentAverages,
} from "./model";
import type { LoadResult, MovementPoint } from "./types";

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
        <button type="button" class="file-btn" id="choose-files">Choose files</button>
        <button type="button" class="file-btn secondary" id="choose-folder">Choose folder</button>
        <button type="button" id="samples">Load sample fixtures</button>
      </div>
      <input class="file-input" id="files" type="file" multiple accept=".xml,.txt,.log,.zip,text/xml,text/plain,application/zip" />
      <input class="file-input" id="folder" type="file" multiple webkitdirectory directory />
      <p class="load-status" id="load-status" role="status" aria-live="polite"></p>
    </section>
    <div class="hero-row">
      <label>Screen name, if the history does not name the hero
        <input id="screen" type="text" autocomplete="off" placeholder="Used when nickname or Dealt to is missing" />
      </label>
      <label>Tournament
        <select id="tournament"><option value="all">Average of loaded tournaments</option></select>
      </label>
    </div>
    <div class="slider-row">
      <label for="min-samples">Minimum tournaments before a hand, cohort line, or movement step is shown</label>
      <input id="min-samples" type="range" min="1" max="1" value="1" />
      <strong id="min-samples-value">1</strong>
    </div>
    <section class="stats" id="stats" hidden></section>
    <section class="bubbles" id="bubbles" hidden></section>
    <section class="charts">
      <article class="chart" id="tourney-chart"></article>
    </section>
    <section class="movement" id="movement" hidden></section>
    <section class="method" id="method">
      <h2>How the average hero stack is calculated</h2>
      <h3>3H series</h3>
      <p>The x value is the tournament hand number. Hand 1 is the first hand of the tournament. A point uses only tournaments whose hand at that tournament hand number was 3-handed. The stack is the hero stack at the start of that hand. The point is the average of those stacks: their sum divided by the number of tournaments included. The slider removes the point when fewer tournaments than the minimum were 3-handed at that tournament hand.</p>
      <h3>HU series</h3>
      <p>The x value is the heads-up hand number inside the tournament. HU hand 1 is the first hand dealt with two players left, even if that was tournament hand 8 or 12. HU hand 2 is the next heads-up hand, and so on. A point uses only tournaments that reached that heads-up hand. The stack is the hero stack at the start of that heads-up hand. The point is the average of those stacks: their sum divided by the number of tournaments included. The slider removes the point when fewer tournaments than the minimum reached that heads-up hand. If enough tournaments reached heads-up, the HU line still starts at HU hand 1.</p>
      <p>The two series share one chart. The same x number is a tournament hand for the 3H line and a heads-up hand for the HU line. The HU line is not plotted against tournament hand number.</p>
      <h3>3H cohort average</h3>
      <p>The cohort is every loaded tournament, and that cohort size stays the same at later hands. For a tournament hand number, a tournament that was still 3-handed contributes the hero stack at the start of that hand. If the tournament had already ended or gone heads-up, it stays in the average and carries forward the hero stack from immediately before that exit. Going heads-up carries the stack at the start of the first heads-up hand. A bust carries 0 only when the hero was eliminated. A win carries the winning stack, the full chip total in these Spins. The slider uses the cohort size, so the cohort line stays visible while that size meets the minimum.</p>
      <h3>HU cohort average</h3>
      <p>The cohort is every tournament that reached heads-up. For a heads-up hand number, a tournament still playing that hand contributes the hero stack at the start of it. If the tournament had already ended, it stays in the average and carries forward the stack from immediately before the exit. A bust carries 0. A win carries the winning stack. The slider uses this cohort size, which does not shrink as heads-up hands go on.</p>
      <h3>Average chip movement between hands</h3>
      <p>This is separate from the average stack. For each step, a tournament contributes the change in its own hero stack from the start of one hand to the start of the next. If the stack is 500 at hand 1 and 550 at hand 2, that tournament contributes +50 for the step from hand 1 to hand 2. The step is the average of those movements.</p>
      <p>A 3H step from tournament hand N to tournament hand N+1 includes only tournaments that played both of those hands 3-handed. A HU step from heads-up hand N to heads-up hand N+1 includes only tournaments that played both of those heads-up hands. A tournament that did not play both hands is left out of that step. It is not counted as 0. The slider hides a step when fewer tournaments than the minimum contributed.</p>
    </section>
    <section class="messages" id="messages"></section>
  </main>
`;

const drop = document.querySelector<HTMLElement>("#drop")!;
const stats = document.querySelector<HTMLElement>("#stats")!;
const messages = document.querySelector<HTMLElement>("#messages")!;
const tournamentSelect = document.querySelector<HTMLSelectElement>("#tournament")!;
const screenInput = document.querySelector<HTMLInputElement>("#screen")!;
const tourneyChart = document.querySelector<HTMLElement>("#tourney-chart")!;
const movementSection = document.querySelector<HTMLElement>("#movement")!;
const THREE_COLOR = "#7aa2f7";
const HU_COLOR = "#bb9af7";
const THREE_COHORT_COLOR = "#7dcfff";
const HU_COHORT_COLOR = "#ff9e64";
const statsBubbles = document.querySelector<HTMLElement>("#bubbles")!;
const minSamplesInput = document.querySelector<HTMLInputElement>("#min-samples")!;
const minSamplesValue = document.querySelector<HTMLElement>("#min-samples-value")!;
const loadStatus = document.querySelector<HTMLElement>("#load-status")!;
const filesInput = document.querySelector<HTMLInputElement>("#files")!;
const folderInput = document.querySelector<HTMLInputElement>("#folder")!;
let directoryApiBlocked = false;

interface DirectoryHandle {
  kind: "directory";
  name: string;
  values: () => AsyncIterable<DirectoryHandle | FileHandle>;
}

interface FileHandle {
  kind: "file";
  name: string;
  getFile: () => Promise<File>;
}

interface DirectoryPickerWindow {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<DirectoryHandle>;
}

function setStatus(text: string): void {
  loadStatus.textContent = text;
}

function isTopLevel(): boolean {
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

function blockedFolderMessage(): string {
  return "This view blocked folder selection. Open Chip Trajectory in a normal browser tab and choose the folder there, or use Choose files and select the histories or the zip.";
}

function openFilePicker(input: HTMLInputElement): void {
  input.value = "";
  const picker = input as HTMLInputElement & { showPicker?: () => void };
  try {
    if (typeof picker.showPicker === "function") picker.showPicker();
    else input.click();
  } catch (error) {
    const message = error instanceof Error ? error.message : "The file window could not be opened.";
    setStatus(`${message} ${input === folderInput ? blockedFolderMessage() : "Use Choose files again, or drop the histories onto the page."}`);
  }
}

let loadedTexts: NamedText[] = [];
let loadedSkipped: LoadResult["skipped"] = [];
let result: LoadResult | null = null;

function setStat(label: string, value: string): string {
  return `<div class="stat"><b>${value}</b><span>${label}</span></div>`;
}

function count(value: number): string {
  return value.toLocaleString("en-GB");
}

function changeText(value: number | null): string {
  return value == null ? "—" : `${formatSignedChips(value)} chips`;
}

function render(): void {
  if (!result) {
    stats.hidden = true;
    statsBubbles.hidden = true;
    movementSection.hidden = true;
    movementSection.replaceChildren();
    renderChart(tourneyChart, [], {
      title: "Average Hero Stack by Tournament Hand #",
      empty: "Load histories to see the average hero stack by hand.",
      axisNote: "3H uses tournament hand number. HU uses heads-up hand number, starting at HU hand 1. Cohort lines keep finished tournaments in the average.",
    });
    messages.replaceChildren();
    return;
  }

  const selected = tournamentSelect.value;
  const tournament = result.tournaments.find((item) => item.id === selected);
  const averaging = !tournament;
  const minSamples = averaging ? Number(minSamplesInput.value) : 1;
  minSamplesInput.disabled = !averaging;
  const threeSeries = tournament ? singleStreetSeries(tournament, 3) : streetSeries(result.tournaments, 3);
  const huSeries = tournament
    ? singleSeries(tournament.huStacks)
    : averageSeries(result.tournaments.map((item) => item.huStacks));
  const threePoints = filterByMinSamples(threeSeries, minSamples);
  const huPoints = filterByMinSamples(huSeries, minSamples);
  const cohortSource = tournament ? [tournament] : result.tournaments;
  const threeCohortPoints = filterByMinSamples(threeHandedCohortSeries(cohortSource), minSamples);
  const huCohortPoints = filterByMinSamples(headsUpCohortSeries(cohortSource), minSamples);

  const averages = tournamentAverages(result.tournaments);
  const stackChange = averagePlottedChange(threeSeries);
  const filteredChange = averagePlottedChange(threePoints);
  const huStackChange = averagePlottedChange(huSeries);
  const huFilteredChange = averagePlottedChange(huPoints);

  stats.hidden = false;
  stats.innerHTML = [
    setStat("Tournaments", count(result.tournaments.length)),
    setStat("Hands", count(result.handCount)),
    setStat("Heads-up tournaments", count(result.huTournamentCount)),
    setStat("Heads-up hands", count(result.huHandCount)),
    setStat("Avg tournament length", `${formatAverage(averages.length)} hands`),
    setStat("Avg 3-handed hands", formatAverage(averages.threeHanded)),
    setStat("Avg heads-up hands", formatAverage(averages.headsUp)),
    setStat("Skipped files", count(result.skipped.length)),
    setStat("Hero", result.heroes.join(", ") || "—"),
  ].join("");

  statsBubbles.hidden = false;
  statsBubbles.innerHTML = `
    <div class="bubble" id="stack-change">
      <b>${changeText(stackChange)}</b>
      <span>3H overall change in the plotted 3H average from one tournament hand to the next</span>
    </div>
    <div class="bubble" id="stack-change-filtered">
      <b>${changeText(filteredChange)}</b>
      <span>3H filtered change in the plotted 3H average, using tournament hands with at least ${count(minSamples)} tournament${minSamples === 1 ? "" : "s"}</span>
    </div>
    <div class="bubble" id="hu-stack-change">
      <b>${changeText(huStackChange)}</b>
      <span>HU overall change in the plotted HU average from one heads-up hand to the next</span>
    </div>
    <div class="bubble" id="hu-stack-change-filtered">
      <b>${changeText(huFilteredChange)}</b>
      <span>HU filtered change in the plotted HU average, using heads-up hands with at least ${count(minSamples)} tournament${minSamples === 1 ? "" : "s"}</span>
    </div>
  `;

  const threeMoves = filterMovement(
    threeHandedMovement(tournament ? [tournament] : result.tournaments),
    minSamples,
  );
  const huMoves = filterMovement(headsUpMovement(tournament ? [tournament] : result.tournaments), minSamples);
  renderMovement(threeMoves, huMoves, minSamples);

  renderChart(
    tourneyChart,
    [
      { key: "three", label: "3H", color: THREE_COLOR, points: threePoints },
      { key: "three-cohort", label: "3H cohort", color: THREE_COHORT_COLOR, points: threeCohortPoints },
      { key: "hu", label: "HU", color: HU_COLOR, points: huPoints },
      { key: "hu-cohort", label: "HU cohort", color: HU_COHORT_COLOR, points: huCohortPoints },
    ],
    {
      title: "Average Hero Stack by Tournament Hand #",
      empty: "No hands meet the minimum tournament count.",
      axisNote: "3H uses tournament hand number. HU uses heads-up hand number, starting at HU hand 1. Cohort lines keep finished tournaments in the average.",
    },
  );

  messages.replaceChildren();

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

function renderMovement(threeMoves: MovementPoint[], huMoves: MovementPoint[], minSamples: number): void {
  movementSection.hidden = false;
  const steps = [...new Set([...threeMoves, ...huMoves].map((point) => point.fromHand))].sort((a, b) => a - b);
  const threeByHand = new Map(threeMoves.map((point) => [point.fromHand, point]));
  const huByHand = new Map(huMoves.map((point) => [point.fromHand, point]));
  const rows = steps
    .map((fromHand) => {
      const three = threeByHand.get(fromHand);
      const hu = huByHand.get(fromHand);
      return `<tr>
        <td>${fromHand} to ${fromHand + 1}</td>
        <td data-series="three" data-from="${fromHand}" data-movement="${three ? three.movement : ""}" data-samples="${three ? three.samples : ""}">${three ? changeText(three.movement) : "—"}</td>
        <td>${three ? count(three.samples) : "—"}</td>
        <td data-series="hu" data-from="${fromHand}" data-movement="${hu ? hu.movement : ""}" data-samples="${hu ? hu.samples : ""}">${hu ? changeText(hu.movement) : "—"}</td>
        <td>${hu ? count(hu.samples) : "—"}</td>
      </tr>`;
    })
    .join("");
  movementSection.innerHTML = `
    <h2>Average chip movement between hands</h2>
    <p>Each step averages the hero’s own stack change from the start of one hand to the start of the next. A tournament that did not play both hands is left out. Steps with fewer than ${count(minSamples)} tournament${minSamples === 1 ? "" : "s"} are hidden.</p>
    ${
      rows
        ? `<table>
      <thead>
        <tr>
          <th>Step</th>
          <th>3H movement</th>
          <th>3H tournaments</th>
          <th>HU movement</th>
          <th>HU tournaments</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`
        : `<p class="empty">No movement steps meet the minimum tournament count.</p>`
    }
  `;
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

function syncSlider(): void {
  const max = Math.max(1, result?.tournaments.length ?? 1);
  minSamplesInput.max = String(max);
  if (Number(minSamplesInput.value) > max) minSamplesInput.value = String(max);
  minSamplesValue.textContent = count(Number(minSamplesInput.value));
}

function reparse(): void {
  result = parseTexts(loadedTexts, screenInput.value, loadedSkipped);
  refreshSelect();
  syncSlider();
  render();
}

async function ingest(files: File[]): Promise<void> {
  if (files.length === 0) {
    setStatus("No files were read from that selection. Choose the folder that contains the hand histories, or use Choose files and pick the histories or the zip.");
    return;
  }
  setStatus(`Reading ${files.length.toLocaleString("en-GB")} file${files.length === 1 ? "" : "s"}…`);
  messages.textContent = "Reading files…";
  try {
    const collected = await collectUploads(files);
    loadedTexts = collected.texts;
    loadedSkipped = collected.skipped;
    if (collected.texts.length === 0) {
      reparse();
      setStatus("No hand history files were found in that selection. Nested folders and a zip inside the folder are read. Choose files can also load the histories or the zip.");
      return;
    }
    reparse();
    setStatus("");
  } catch (error) {
    const message = error instanceof Error ? error.message : "The files could not be read.";
    messages.textContent = "";
    setStatus(`Could not load those histories: ${message}`);
  }
}

async function readDirectory(directory: DirectoryHandle, prefix: string, files: File[]): Promise<void> {
  for await (const entry of directory.values()) {
    if (entry.name.startsWith(".") || entry.name === "__MACOSX") continue;
    const path = `${prefix}/${entry.name}`;
    if (entry.kind === "file") {
      const file = await entry.getFile();
      files.push(rememberRelativePath(file, path));
      continue;
    }
    await readDirectory(entry, path, files);
  }
}

async function pickFolderWithDirectoryApi(): Promise<void> {
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) {
    openFilePicker(folderInput);
    return;
  }
  try {
    const directory = await picker({ mode: "read" });
    setStatus("Reading folder…");
    const files: File[] = [];
    await readDirectory(directory, directory.name, files);
    await ingest(files);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      setStatus("");
      return;
    }
    directoryApiBlocked = true;
    const message = error instanceof Error ? error.message : "Folder selection failed.";
    setStatus(`${message} Click Choose folder again to use the browser folder window, or use Choose files.`);
  }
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

document.querySelector("#choose-files")!.addEventListener("click", () => {
  setStatus("");
  openFilePicker(filesInput);
});
document.querySelector("#choose-folder")!.addEventListener("click", () => {
  setStatus("");
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!directoryApiBlocked && typeof picker === "function" && isTopLevel()) {
    void pickFolderWithDirectoryApi();
    return;
  }
  if (!isTopLevel()) {
    setStatus("If no folder window opens, this preview blocked folder selection. Open the app in a normal browser tab, or use Choose files.");
  }
  openFilePicker(folderInput);
});
filesInput.addEventListener("change", () => {
  void ingest([...(filesInput.files ?? [])]);
});
folderInput.addEventListener("change", () => {
  void ingest([...(folderInput.files ?? [])]);
});
document.querySelector("#samples")!.addEventListener("click", () => {
  void loadSamples();
});
tournamentSelect.addEventListener("change", () => render());
minSamplesInput.addEventListener("input", () => {
  minSamplesValue.textContent = count(Number(minSamplesInput.value));
  render();
});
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
  void readDrop(transfer).then((files) => ingest(files)).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "The dropped files could not be read.";
    setStatus(`Could not read the dropped histories: ${message}`);
  });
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
