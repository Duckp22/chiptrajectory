import { parseChipAmount } from "../chips";
import { parseHistoryDate } from "../dates";
import type { ParsedHand } from "../types";

export interface StarsParse {
  hands: ParsedHand[];
  hero: string | null;
  skippedReason: string | null;
  ignoredHands: number;
}

const HEADER =
  /^PokerStars(?:\.[A-Za-z]+)? Hand #(\d+):\s+Tournament #(\d+),.*?Hold'em No Limit.*? - (\d{4}\/\d{2}\/\d{2} \d{1,2}:\d{2}:\d{2})/m;
const TABLE = /^Table '.*' (\d+)-max Seat #\d+ is the button\s*$/m;
const SEAT = /^Seat (\d+): (.+) \(([\d,]+) in chips(?:, [^)]*)?\)/;
const DEALT = /^Dealt to (.+) \[.+\]\s*$/m;

export function looksLikePokerStars(text: string): boolean {
  return /PokerStars(?:\.[A-Za-z]+)? Hand #/.test(text);
}

function splitHands(text: string): string[] {
  const normalized = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  return normalized
    .split(/(?=^PokerStars(?:\.[A-Za-z]+)? Hand #)/m)
    .map((part) => part.trim())
    .filter((part) => part.startsWith("PokerStars"));
}

function chipToken(raw: string): number | null {
  return parseChipAmount(raw.replace(/[$€£]/g, ""));
}

function pokerStarsEndStack(block: string, hero: string, startStack: number): number {
  let invested = 0;
  let street = 0;
  let collected = 0;
  const escaped = hero.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const action = new RegExp(`^${escaped}: (.*)$`);
  for (const line of block.split("\n")) {
    if (line.startsWith("*** FLOP") || line.startsWith("*** TURN") || line.startsWith("*** RIVER")) {
      street = 0;
      continue;
    }
    if (line.startsWith("***")) continue;
    const returned = line.match(new RegExp(`^Uncalled bet \\(([^)]+)\\) returned to ${escaped}$`));
    if (returned) {
      const amount = chipToken(returned[1]) ?? 0;
      invested -= amount;
      street -= amount;
      continue;
    }
    const collectedLine = line.match(new RegExp(`^${escaped} collected ([^ ]+) from`));
    if (collectedLine) {
      collected += chipToken(collectedLine[1]) ?? 0;
      continue;
    }
    const acted = line.match(action);
    if (!acted) continue;
    const text = acted[1];
    const raise = text.match(/raises .* to ([^\s]+)/);
    const add = text.match(/^(?:posts (?:the ante|small blind|big blind|small & big blinds)|calls|bets) ([^\s]+)/);
    if (raise) {
      const to = chipToken(raise[1]);
      if (to == null) continue;
      invested += to - street;
      street = to;
    } else if (add) {
      const amount = chipToken(add[1]);
      if (amount == null) continue;
      invested += amount;
      street += amount;
    }
  }
  return Math.max(0, startStack - invested + collected);
}

function heroFromHands(blocks: string[], screenName: string): string | null {
  const counts = new Map<string, number>();
  for (const block of blocks) {
    const dealt = block.match(DEALT);
    if (dealt) counts.set(dealt[1], (counts.get(dealt[1]) ?? 0) + 1);
  }
  if (counts.size > 0) {
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  const typed = screenName.trim();
  return typed || null;
}

export function parsePokerStars(text: string, sourceFile: string, screenName: string): StarsParse {
  const blocks = splitHands(text);
  if (blocks.length === 0) {
    return { hands: [], hero: null, skippedReason: "No PokerStars hands found", ignoredHands: 0 };
  }
  const hero = heroFromHands(blocks, screenName);
  if (!hero) {
    return {
      hands: [],
      hero: null,
      skippedReason: "No Dealt to line and no screen name entered",
      ignoredHands: blocks.length,
    };
  }

  const hands: ParsedHand[] = [];
  let ignored = 0;
  for (const block of blocks) {
    const header = block.match(HEADER);
    const table = block.match(TABLE);
    if (!header || !table) {
      ignored += 1;
      continue;
    }
    const tableSize = Number(table[1]);
    // Spin & Go histories do not print the words "Spin & Go". The public
    // tournament text uses a 3-max table; heads-up hands keep that table size
    // and list the two remaining seats.
    if (tableSize !== 3) {
      ignored += 1;
      continue;
    }
    const seats: { name: string; stack: number }[] = [];
    for (const line of block.split("\n")) {
      const seat = line.match(SEAT);
      if (!seat) {
        if (seats.length > 0 && !line.startsWith("Seat ")) break;
        continue;
      }
      const stack = parseChipAmount(seat[3]);
      if (stack == null) continue;
      seats.push({ name: seat[2], stack });
    }
    const heroSeat = seats.find((seat) => seat.name === hero);
    if (!heroSeat || seats.length < 2) {
      ignored += 1;
      continue;
    }
    const et = block.match(/\[(\d{4}\/\d{2}\/\d{2} \d{1,2}:\d{2}:\d{2}) ET\]/);
    hands.push({
      site: "pokerstars",
      tournamentId: header[2],
      tournamentName: `Spin ${header[2]}`,
      handId: header[1],
      startedAt: parseHistoryDate(et?.[1] ?? header[3]),
      hero,
      heroStack: heroSeat.stack,
      heroEndStack: pokerStarsEndStack(block, hero, heroSeat.stack),
      playersAtTable: seats.length,
      sourceFile,
    });
  }

  const byTournament = new Map<string, ParsedHand[]>();
  for (const hand of hands) {
    const list = byTournament.get(hand.tournamentId) ?? [];
    list.push(hand);
    byTournament.set(hand.tournamentId, list);
  }
  for (const list of byTournament.values()) {
    list.sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0) || (a.handId < b.handId ? -1 : 1));
    for (let index = 0; index < list.length - 1; index += 1) {
      list[index].heroEndStack = list[index + 1].heroStack;
    }
  }

  if (hands.length === 0) {
    const cashOnly = blocks.every((block) => !/Tournament #/.test(block));
    return {
      hands: [],
      hero,
      skippedReason: cashOnly
        ? "Cash-game hands are not graphed"
        : "No 3-max Spin tournament hands with the hero seated",
      ignoredHands: ignored,
    };
  }
  return { hands, hero, skippedReason: null, ignoredHands: ignored };
}
