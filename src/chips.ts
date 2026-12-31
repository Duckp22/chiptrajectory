/** Tournament chip amounts. iPoker writes thousands separators, e.g. "1,011". */
export function parseChipAmount(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const cleaned = raw.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function formatChips(value: number): string {
  const digits = Number.isInteger(value) ? 0 : 1;
  return value.toLocaleString("en-GB", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function formatSignedChips(value: number): string {
  const formatted = Math.abs(value).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `−${formatted}`;
  return formatted;
}

export function formatAverage(value: number): string {
  return value.toLocaleString("en-GB", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
}
