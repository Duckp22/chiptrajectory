import type { LoadResult, MovementPoint, ParsedHand, SeriesPoint, SkippedFile, Tournament } from "./types";

function compareHands(a: ParsedHand, b: ParsedHand): number {
  if (a.startedAt != null && b.startedAt != null && a.startedAt !== b.startedAt) {
    return a.startedAt - b.startedAt;
  }
  if (a.handId !== b.handId) return a.handId < b.handId ? -1 : 1;
  return 0;
}

export function buildTournaments(hands: ParsedHand[]): Tournament[] {
  const groups = new Map<string, ParsedHand[]>();
  for (const hand of hands) {
    const key = `${hand.site}:${hand.tournamentId}`;
    const list = groups.get(key) ?? [];
    list.push(hand);
    groups.set(key, list);
  }

  const tournaments: Tournament[] = [];
  for (const [id, group] of groups) {
    const seen = new Set<string>();
    const unique = group.filter((hand) => {
      if (seen.has(hand.handId)) return false;
      seen.add(hand.handId);
      return true;
    });
    unique.sort(compareHands);
    const stacks = unique.map((hand) => hand.heroStack);
    const huStacks = unique.filter((hand) => hand.playersAtTable === 2).map((hand) => hand.heroStack);
    tournaments.push({
      id,
      site: unique[0].site,
      name: unique[0].tournamentName,
      hero: unique[0].hero,
      hands: unique,
      stacks,
      huStacks,
    });
  }

  tournaments.sort((a, b) => {
    const aTime = a.hands[0]?.startedAt ?? 0;
    const bTime = b.hands[0]?.startedAt ?? 0;
    if (aTime !== bTime) return aTime - bTime;
    return a.id < b.id ? -1 : 1;
  });
  return tournaments;
}

export function averageSeries(curves: number[][]): SeriesPoint[] {
  const longest = curves.reduce((max, curve) => Math.max(max, curve.length), 0);
  const points: SeriesPoint[] = [];
  for (let index = 0; index < longest; index += 1) {
    let sum = 0;
    let samples = 0;
    for (const curve of curves) {
      if (index < curve.length) {
        sum += curve[index];
        samples += 1;
      }
    }
    if (samples > 0) {
      points.push({ hand: index + 1, stack: sum / samples, samples });
    }
  }
  return points;
}

export function singleSeries(stacks: number[]): SeriesPoint[] {
  return stacks.map((stack, index) => ({ hand: index + 1, stack, samples: 1 }));
}

export function filterByMinSamples(points: SeriesPoint[], minSamples: number): SeriesPoint[] {
  const floor = Math.max(1, minSamples);
  return points.filter((point) => point.samples >= floor);
}

export function averagePlottedChange(points: SeriesPoint[]): number | null {
  const ordered = [...points].sort((a, b) => a.hand - b.hand);
  let sum = 0;
  let count = 0;
  for (let index = 1; index < ordered.length; index += 1) {
    const gap = ordered[index].hand - ordered[index - 1].hand;
    if (gap <= 0) continue;
    sum += (ordered[index].stack - ordered[index - 1].stack) / gap;
    count += 1;
  }
  return count === 0 ? null : sum / count;
}

export function streetSeries(tournaments: Tournament[], playersAtTable: number): SeriesPoint[] {
  const longest = tournaments.reduce((max, tournament) => Math.max(max, tournament.hands.length), 0);
  const points: SeriesPoint[] = [];
  for (let index = 0; index < longest; index += 1) {
    let sum = 0;
    let samples = 0;
    for (const tournament of tournaments) {
      const hand = tournament.hands[index];
      if (!hand || hand.playersAtTable !== playersAtTable) continue;
      sum += hand.heroStack;
      samples += 1;
    }
    if (samples > 0) points.push({ hand: index + 1, stack: sum / samples, samples });
  }
  return points;
}

function movementFromPairs(pairs: Array<Array<number | null>>): MovementPoint[] {
  const longest = pairs.reduce((max, pair) => Math.max(max, pair.length), 0);
  const points: MovementPoint[] = [];
  for (let index = 0; index < longest; index += 1) {
    let sum = 0;
    let samples = 0;
    for (const pair of pairs) {
      const movement = pair[index];
      if (movement == null) continue;
      sum += movement;
      samples += 1;
    }
    if (samples > 0) {
      points.push({ fromHand: index + 1, toHand: index + 2, movement: sum / samples, samples });
    }
  }
  return points;
}

export function threeHandedMovement(tournaments: Tournament[]): MovementPoint[] {
  return movementFromPairs(
    tournaments.map((tournament) => {
      const steps: Array<number | null> = [];
      for (let index = 1; index < tournament.hands.length; index += 1) {
        const previous = tournament.hands[index - 1];
        const next = tournament.hands[index];
        steps.push(
          previous.playersAtTable === 3 && next.playersAtTable === 3 ? next.heroStack - previous.heroStack : null,
        );
      }
      return steps;
    }),
  );
}

export function headsUpMovement(tournaments: Tournament[]): MovementPoint[] {
  return movementFromPairs(
    tournaments.map((tournament) =>
      tournament.huStacks.slice(1).map((stack, index) => stack - tournament.huStacks[index]),
    ),
  );
}

export function filterMovement(points: MovementPoint[], minSamples: number): MovementPoint[] {
  const floor = Math.max(1, minSamples);
  return points.filter((point) => point.samples >= floor);
}

function threeHandedExitStack(tournament: Tournament): number {
  let lastThree = -1;
  for (let index = 0; index < tournament.hands.length; index += 1) {
    if (tournament.hands[index].playersAtTable === 3) lastThree = index;
  }
  if (lastThree < 0) return tournament.hands[0]?.heroEndStack ?? 0;
  const next = tournament.hands[lastThree + 1];
  if (next) return next.heroStack;
  return tournament.hands[lastThree].heroEndStack;
}

function headsUpExitStack(tournament: Tournament): number {
  for (let index = tournament.hands.length - 1; index >= 0; index -= 1) {
    if (tournament.hands[index].playersAtTable === 2) return tournament.hands[index].heroEndStack;
  }
  return 0;
}

export function threeHandedCohortSeries(tournaments: Tournament[]): SeriesPoint[] {
  if (tournaments.length === 0) return [];
  const longest = tournaments.reduce((max, tournament) => Math.max(max, tournament.hands.length), 0);
  const points: SeriesPoint[] = [];
  for (let index = 0; index < longest; index += 1) {
    let sum = 0;
    for (const tournament of tournaments) {
      const hand = tournament.hands[index];
      sum += hand && hand.playersAtTable === 3 ? hand.heroStack : threeHandedExitStack(tournament);
    }
    points.push({ hand: index + 1, stack: sum / tournaments.length, samples: tournaments.length });
  }
  return points;
}

export function headsUpCohortSeries(tournaments: Tournament[]): SeriesPoint[] {
  const cohort = tournaments.filter((tournament) => tournament.huStacks.length > 0);
  if (cohort.length === 0) return [];
  const longest = cohort.reduce((max, tournament) => Math.max(max, tournament.huStacks.length), 0);
  const points: SeriesPoint[] = [];
  for (let index = 0; index < longest; index += 1) {
    let sum = 0;
    for (const tournament of cohort) {
      sum += index < tournament.huStacks.length ? tournament.huStacks[index] : headsUpExitStack(tournament);
    }
    points.push({ hand: index + 1, stack: sum / cohort.length, samples: cohort.length });
  }
  return points;
}

export function singleStreetSeries(tournament: Tournament, playersAtTable: number): SeriesPoint[] {
  return tournament.hands.flatMap((hand, index) =>
    hand.playersAtTable === playersAtTable ? [{ hand: index + 1, stack: hand.heroStack, samples: 1 }] : [],
  );
}

export function tournamentAverages(tournaments: Tournament[]): {
  length: number;
  threeHanded: number;
  headsUp: number;
} {
  if (tournaments.length === 0) return { length: 0, threeHanded: 0, headsUp: 0 };
  const length = tournaments.reduce((sum, tournament) => sum + tournament.hands.length, 0) / tournaments.length;
  const threeHanded =
    tournaments.reduce(
      (sum, tournament) => sum + tournament.hands.filter((hand) => hand.playersAtTable === 3).length,
      0,
    ) / tournaments.length;
  const headsUp = tournaments.reduce((sum, tournament) => sum + tournament.huStacks.length, 0) / tournaments.length;
  return { length, threeHanded, headsUp };
}

export function summarize(tournaments: Tournament[], skipped: SkippedFile[], notes: string[]): LoadResult {
  const heroes = [...new Set(tournaments.map((tournament) => tournament.hero))];
  return {
    tournaments,
    skipped,
    notes,
    heroes,
    handCount: tournaments.reduce((sum, tournament) => sum + tournament.hands.length, 0),
    huHandCount: tournaments.reduce((sum, tournament) => sum + tournament.huStacks.length, 0),
    huTournamentCount: tournaments.filter((tournament) => tournament.huStacks.length > 0).length,
  };
}
