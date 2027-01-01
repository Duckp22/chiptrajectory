import { parseChipAmount } from "../chips";
import { parseHistoryDate } from "../dates";
import type { ParsedHand } from "../types";

export interface IpokerParse {
  hands: ParsedHand[];
  hero: string | null;
  skippedReason: string | null;
}

function tagText(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"));
  return match?.[1]?.trim() ?? "";
}

function attrs(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([:\w-]+)\s*=\s*"([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) out[match[1]] = match[2];
  return out;
}

function isSpinTwister(header: string, maxPlayersSeen: number): boolean {
  const name = `${tagText(header, "tournamentname")} ${tagText(header, "tablename")}`.toLowerCase();
  const tablesize = Number(tagText(header, "tablesize"));
  if (name.includes("twister") || name.includes("spin")) return true;
  if (tablesize === 3) return true;
  const tournament = Boolean(tagText(header, "tournamentcode") || tagText(header, "tournamentname"));
  return tournament && maxPlayersSeen > 0 && maxPlayersSeen <= 3;
}

export function looksLikeIpoker(text: string): boolean {
  return /<session[\s>]/i.test(text) && /<game\s+gamecode=/i.test(text);
}

export function parseIpoker(text: string, sourceFile: string, screenName: string): IpokerParse {
  if (!/<session[\s>]/i.test(text)) {
    return { hands: [], hero: null, skippedReason: "No iPoker session element" };
  }
  if (!/<\/session>/i.test(text) || !/<\/game>/i.test(text)) {
    return { hands: [], hero: null, skippedReason: "XML could not be parsed" };
  }
  if (!looksLikeIpoker(text)) {
    return { hands: [], hero: null, skippedReason: "No iPoker session and game elements" };
  }

  const sessions = text.split(/<session\b/i).slice(1);
  const hands: ParsedHand[] = [];
  const heroes = new Set<string>();
  const reasons: string[] = [];

  for (const sessionBody of sessions) {
    const sessionOpen = sessionBody.match(/^([^>]*)>/);
    const sessionAttrs = attrs(sessionOpen?.[1] ?? "");
    const headerEnd = sessionBody.search(/<game\b/i);
    const header = headerEnd >= 0 ? sessionBody.slice(0, headerEnd) : sessionBody;
    const nickname = tagText(header, "nickname");
    const hero = nickname || screenName.trim();
    if (!hero) {
      reasons.push("no nickname in the history; enter a screen name");
      continue;
    }
    heroes.add(hero);

    const games = [...sessionBody.matchAll(/<game\b([^>]*)>([\s\S]*?)<\/game>/gi)];
    let maxPlayers = 0;
    const parsedGames = games.map((game) => {
      const players = [...game[2].matchAll(/<player\b([^>]*)\/?>/gi)].map((player) => attrs(player[1]));
      maxPlayers = Math.max(maxPlayers, players.length);
      return { attrs: attrs(game[1]), body: game[2], players };
    });

    if (!isSpinTwister(header, maxPlayers)) {
      reasons.push("not a Twister or Spin tournament");
      continue;
    }

    const tournamentId = tagText(header, "tournamentcode") || sessionAttrs.sessioncode || sourceFile;
    const tournamentName = tagText(header, "tournamentname") || tagText(header, "tablename") || tournamentId;
    const sessionDate = tagText(header, "startdate");

    for (const game of parsedGames) {
      const heroPlayer = game.players.find((player) => player.name === hero);
      if (!heroPlayer) continue;
      const stack = parseChipAmount(heroPlayer.chips);
      if (stack == null) {
        reasons.push(`hand ${game.attrs.gamecode ?? "?"} has an unreadable chip count`);
        continue;
      }
      const gameGeneral = game.body.match(/<general\b[^>]*>([\s\S]*?)<\/general>/i)?.[1] ?? game.body;
      hands.push({
        site: "ipoker",
        tournamentId,
        tournamentName,
        handId: game.attrs.gamecode || `${tournamentId}-${hands.length + 1}`,
        startedAt: parseHistoryDate(tagText(gameGeneral, "startdate")) ?? parseHistoryDate(sessionDate),
        hero,
        heroStack: stack,
        heroEndStack: stack,
        playersAtTable: game.players.length,
        sourceFile,
      });
    }

    const sessionHands = hands.filter((hand) => hand.tournamentId === tournamentId && hand.sourceFile === sourceFile);
    const chipTotal = parsedGames[0]?.players.reduce((sum, player) => sum + (parseChipAmount(player.chips) ?? 0), 0) ?? 0;
    const place = Number(tagText(header, "place"));
    for (let index = 0; index < sessionHands.length; index += 1) {
      const next = sessionHands[index + 1];
      if (next) sessionHands[index].heroEndStack = next.heroStack;
      else sessionHands[index].heroEndStack = place === 1 ? chipTotal : 0;
    }
  }

  if (hands.length === 0) {
    return {
      hands: [],
      hero: [...heroes][0] ?? null,
      skippedReason: reasons[0] ?? "no hero hands found",
    };
  }
  return { hands, hero: [...heroes][0] ?? null, skippedReason: null };
}
