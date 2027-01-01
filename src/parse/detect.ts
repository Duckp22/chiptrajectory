import { looksLikeIpoker } from "./ipoker";
import { looksLikePokerStars } from "./pokerstars";
import type { Site } from "../types";

export function detectSite(text: string, filename: string): Site | null {
  const sample = text.slice(0, 4000);
  if (looksLikeIpoker(sample) || (filename.toLowerCase().endsWith(".xml") && /<session[\s>]/i.test(sample))) {
    return "ipoker";
  }
  if (looksLikePokerStars(sample)) return "pokerstars";
  if (looksLikeIpoker(text)) return "ipoker";
  if (looksLikePokerStars(text)) return "pokerstars";
  return null;
}
