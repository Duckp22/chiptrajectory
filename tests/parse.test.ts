import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { parseChipAmount } from "../src/chips";
import { parseHistoryDate } from "../src/dates";
import { collectUploads, parseTexts, rememberRelativePath } from "../src/load";
import { averagePlottedChange, averageSeries, filterByMinSamples, headsUpCohortSeries, headsUpMovement, streetSeries, threeHandedCohortSeries, threeHandedMovement, tournamentAverages } from "../src/model";
import { parseIpoker } from "../src/parse/ipoker";
import { parsePokerStars } from "../src/parse/pokerstars";

const fixture = (path: string) => readFileSync(resolve("public/fixtures", path), "utf8");

describe("chip and date formats from the iPoker Twister download", () => {
  it("reads thousands separators", () => {
    expect(parseChipAmount("1,011")).toBe(1011);
    expect(parseChipAmount("500")).toBe(500);
  });

  it("reads MM-DD-YYYY Twister dates", () => {
    expect(parseHistoryDate("09-24-2026 23:02:28")).toBe(Date.UTC(2026, 8, 24, 23, 2, 28));
  });
});

describe("iPoker parser", () => {
  it("uses the session nickname and the starting stack on each hand", () => {
    const parsed = parseIpoker(fixture("ipoker/twister-win.xml"), "twister-win.xml", "");
    expect(parsed.skippedReason).toBeNull();
    expect(parsed.hero).toBe("SampleHero");
    expect(parsed.hands.map((hand) => hand.heroStack)).toEqual([500, 620, 900, 1100]);
    expect(parsed.hands.map((hand) => hand.heroEndStack)).toEqual([620, 900, 1100, 1500]);
    expect(parsed.hands.map((hand) => hand.playersAtTable)).toEqual([3, 3, 2, 2]);
  });

  it("asks for a screen name when nickname is absent", () => {
    const xml = fixture("ipoker/twister-win.xml").replace("<nickname>SampleHero</nickname>", "<nickname></nickname>");
    expect(parseIpoker(xml, "noname.xml", "").skippedReason).toMatch(/screen name/);
    const parsed = parseIpoker(xml, "noname.xml", "SampleHero");
    expect(parsed.hands).toHaveLength(4);
  });
});

describe("PokerStars parser", () => {
  it("reads Dealt to and 3-max starting stacks", () => {
    const parsed = parsePokerStars(fixture("pokerstars/spin-win.txt"), "spin-win.txt", "");
    expect(parsed.hero).toBe("SampleHero");
    expect(parsed.hands.map((hand) => hand.heroStack)).toEqual([500, 480, 760, 900]);
    expect(parsed.hands.map((hand) => hand.heroEndStack)).toEqual([480, 760, 900, 885]);
    expect(parsed.hands.map((hand) => hand.playersAtTable)).toEqual([3, 3, 2, 2]);
  });
});

describe("folder uploads", () => {
  it("reads nested history files and a zip inside the chosen folder", async () => {
    const zip = new JSZip();
    zip.file("session/hand.xml", fixture("ipoker/twister-win.xml"));
    const packed = await zip.generateAsync({ type: "arraybuffer" });
    const nested = rememberRelativePath(
      new File([fixture("ipoker/twister-hu-loss.xml")], "twister-hu-loss.xml", { type: "text/xml" }),
      "hands/nested/twister-hu-loss.xml",
    );
    const archive = rememberRelativePath(
      new File([packed], "histories.zip", { type: "application/zip" }),
      "hands/more/histories.zip",
    );
    const collected = await collectUploads([nested, archive]);
    expect(collected.skipped).toEqual([]);
    expect(collected.texts.map((item) => item.name).sort()).toEqual([
      "hands/more/histories.zip:session/hand.xml",
      "hands/nested/twister-hu-loss.xml",
    ]);
    const result = parseTexts(collected.texts, "");
    expect(result.tournaments).toHaveLength(2);
    expect(result.handCount).toBe(8);
  });
});

describe("sample load", () => {
  it("averages tournaments and heads-up separately and skips bad files", () => {
    const result = parseTexts(
      [
        { name: "twister-win.xml", text: fixture("ipoker/twister-win.xml") },
        { name: "twister-hu-loss.xml", text: fixture("ipoker/twister-hu-loss.xml") },
        { name: "spin-win.txt", text: fixture("pokerstars/spin-win.txt") },
        { name: "spin-hu-loss.txt", text: fixture("pokerstars/spin-hu-loss.txt") },
        { name: "cash-hand.txt", text: fixture("skip/cash-hand.txt") },
        { name: "broken.xml", text: fixture("skip/broken.xml") },
      ],
      "",
    );
    expect(result.tournaments).toHaveLength(4);
    expect(result.handCount).toBe(16);
    expect(result.huTournamentCount).toBe(4);
    expect(result.huHandCount).toBe(8);
    expect(result.skipped.map((item) => item.name).sort()).toEqual(["broken.xml", "cash-hand.txt"]);

    const tournament = averageSeries(result.tournaments.map((item) => item.stacks));
    expect(tournament.map((point) => point.stack)).toEqual([500, 517.5, 750, 712.5]);

    const headsUp = averageSeries(result.tournaments.map((item) => item.huStacks));
    expect(headsUp.map((point) => point.hand)).toEqual([1, 2]);
    expect(headsUp.map((point) => point.stack)).toEqual([750, 712.5]);
    expect(headsUp.map((point) => point.samples)).toEqual([4, 4]);
    expect(filterByMinSamples(tournament, 4).map((point) => point.hand)).toEqual([1, 2, 3, 4]);

    const averages = tournamentAverages(result.tournaments);
    expect(averages.length).toBe(4);
    expect(averages.threeHanded).toBe(2);
    expect(averages.headsUp).toBe(2);
    const three = streetSeries(result.tournaments, 3);
    expect(three.map((point) => point.hand)).toEqual([1, 2]);
    expect(three.map((point) => point.stack)).toEqual([500, 517.5]);
    expect(averagePlottedChange(three)).toBeCloseTo(17.5, 5);
    expect(averagePlottedChange(filterByMinSamples(three, 4))).toBeCloseTo(17.5, 5);
    const headsUpByHand = averageSeries(result.tournaments.map((item) => item.huStacks));
    expect(headsUpByHand.map((point) => point.hand)).toEqual([1, 2]);
    expect(headsUpByHand.map((point) => point.stack)).toEqual([750, 712.5]);
    expect(headsUpByHand.map((point) => point.samples)).toEqual([4, 4]);
    const laterHeadsUp = result.tournaments[0];
    expect(laterHeadsUp.hands.findIndex((hand) => hand.playersAtTable === 2)).toBeGreaterThan(0);
    expect(laterHeadsUp.huStacks[0]).toBe(laterHeadsUp.hands.find((hand) => hand.playersAtTable === 2)?.heroStack);

    const threeCohort = threeHandedCohortSeries(result.tournaments);
    expect(threeCohort.every((point) => point.samples === 4)).toBe(true);
    expect(threeCohort[0].stack).toBe(500);
    const huCohort = headsUpCohortSeries(result.tournaments);
    expect(huCohort.every((point) => point.samples === 4)).toBe(true);
    expect(huCohort[0].stack).toBe(750);
    const finished = result.tournaments.find((item) => item.hands.at(-1)?.heroEndStack === 0);
    expect(finished?.hands.at(-1)?.heroEndStack).toBe(0);
    const won = result.tournaments.find((item) => item.hands.at(-1)?.heroEndStack === 1500);
    expect(won?.hands.at(-1)?.heroEndStack).toBe(1500);

    const threeMoves = threeHandedMovement(result.tournaments);
    const expectedThree = result.tournaments.map((item) => item.hands[1].heroStack - item.hands[0].heroStack);
    expect(threeMoves[0]).toMatchObject({ fromHand: 1, toHand: 2, samples: 4 });
    expect(threeMoves[0].movement).toBeCloseTo(expectedThree.reduce((sum, value) => sum + value, 0) / 4, 5);
    expect(threeMoves.every((step) => step.samples === 4)).toBe(true);

    const huMoves = headsUpMovement(result.tournaments);
    const expectedHu = result.tournaments.map((item) => item.huStacks[1] - item.huStacks[0]);
    expect(huMoves).toHaveLength(1);
    expect(huMoves[0]).toMatchObject({ fromHand: 1, toHand: 2, samples: 4 });
    expect(huMoves[0].movement).toBeCloseTo(expectedHu.reduce((sum, value) => sum + value, 0) / 4, 5);
  });
});
