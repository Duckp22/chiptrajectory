import JSZip from "jszip";
import { buildTournaments, summarize } from "./model";
import { detectSite } from "./parse/detect";
import { parseIpoker } from "./parse/ipoker";
import { parsePokerStars } from "./parse/pokerstars";
import type { LoadResult, ParsedHand, SkippedFile } from "./types";

export interface NamedText {
  name: string;
  text: string;
}

const relativePaths = new WeakMap<File, string>();

export function rememberRelativePath(file: File, path: string): File {
  relativePaths.set(file, path);
  return file;
}

export function uploadPath(file: File): string {
  return relativePaths.get(file) || file.webkitRelativePath || file.name;
}

const HISTORY_NAME = /\.(xml|txt|log)$/i;

function decode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  if (!utf8.includes("\uFFFD")) return utf8;
  return new TextDecoder("windows-1252").decode(bytes);
}

async function readFile(file: File): Promise<ArrayBuffer> {
  return file.arrayBuffer();
}

async function expandZip(name: string, buffer: ArrayBuffer, skipped: SkippedFile[]): Promise<NamedText[]> {
  const zip = await JSZip.loadAsync(buffer);
  const out: NamedText[] = [];
  const entries = Object.values(zip.files);
  for (const entry of entries) {
    if (entry.dir) continue;
    const path = entry.name.replace(/\\/g, "/");
    if (path.split("/").some((part) => part.startsWith(".") || part === "__MACOSX")) continue;
    if (path.toLowerCase().endsWith(".zip")) {
      skipped.push({ name: `${name}:${path}`, reason: "Nested zip files are skipped" });
      continue;
    }
    if (!HISTORY_NAME.test(path) && !path.toLowerCase().endsWith(".xml")) {
      // Still try content detection for extensionless history files.
      if (/\.[a-z0-9]+$/i.test(path)) continue;
    }
    try {
      const text = decode(await entry.async("arraybuffer"));
      out.push({ name: `${name}:${path}`, text });
    } catch {
      skipped.push({ name: `${name}:${path}`, reason: "Could not read this zip entry" });
    }
  }
  return out;
}

export async function collectUploads(files: File[]): Promise<{ texts: NamedText[]; skipped: SkippedFile[] }> {
  const texts: NamedText[] = [];
  const skipped: SkippedFile[] = [];
  for (const file of files) {
    const path = uploadPath(file);
    if (path.split("/").some((part) => part.startsWith(".") || part === "__MACOSX")) continue;
    try {
      const buffer = await readFile(file);
      if (file.name.toLowerCase().endsWith(".zip") || file.type === "application/zip") {
        texts.push(...(await expandZip(path, buffer, skipped)));
      } else {
        texts.push({ name: path, text: decode(buffer) });
      }
    } catch {
      skipped.push({ name: path, reason: "Could not read this file" });
    }
  }
  return { texts, skipped };
}

export function parseTexts(texts: NamedText[], screenName: string, priorSkipped: SkippedFile[] = []): LoadResult {
  const hands: ParsedHand[] = [];
  const skipped = [...priorSkipped];
  const notes: string[] = [];

  for (const file of texts) {
    const site = detectSite(file.text, file.name);
    if (!site) {
      skipped.push({ name: file.name, reason: "Not recognised as an iPoker XML or PokerStars text history" });
      continue;
    }
    if (site === "ipoker") {
      const parsed = parseIpoker(file.text, file.name, screenName);
      if (parsed.skippedReason) {
        skipped.push({ name: file.name, reason: parsed.skippedReason });
        continue;
      }
      hands.push(...parsed.hands);
    } else {
      const parsed = parsePokerStars(file.text, file.name, screenName);
      if (parsed.skippedReason) {
        skipped.push({ name: file.name, reason: parsed.skippedReason });
        continue;
      }
      if (parsed.ignoredHands > 0) {
        notes.push(`${file.name}: kept Spin hands and ignored ${parsed.ignoredHands} other hand(s)`);
      }
      hands.push(...parsed.hands);
    }
  }

  return summarize(buildTournaments(hands), skipped, notes);
}

export async function loadFiles(files: File[], screenName: string): Promise<LoadResult> {
  const { texts, skipped } = await collectUploads(files);
  return parseTexts(texts, screenName, skipped);
}
