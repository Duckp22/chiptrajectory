export type Site = "ipoker" | "pokerstars";

export interface ParsedHand {
  site: Site;
  tournamentId: string;
  tournamentName: string;
  handId: string;
  startedAt: number | null;
  hero: string;
  heroStack: number;
  heroEndStack: number;
  playersAtTable: number;
  sourceFile: string;
}

export interface Tournament {
  id: string;
  site: Site;
  name: string;
  hero: string;
  hands: ParsedHand[];
  stacks: number[];
  huStacks: number[];
}

export interface SkippedFile {
  name: string;
  reason: string;
}

export interface LoadResult {
  tournaments: Tournament[];
  skipped: SkippedFile[];
  notes: string[];
  heroes: string[];
  handCount: number;
  huHandCount: number;
  huTournamentCount: number;
}

export interface SeriesPoint {
  hand: number;
  stack: number;
  samples: number;
}

export interface MovementPoint {
  fromHand: number;
  toHand: number;
  movement: number;
  samples: number;
}
