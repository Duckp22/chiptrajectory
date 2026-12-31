/** iPoker Twister downloads use MM-DD-YYYY. Older public samples use YYYY-MM-DD. */
export function parseHistoryDate(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const text = raw.trim();
  let match = text.match(/^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (match) {
    const month = Number(match[1]);
    const day = Number(match[2]);
    const year = Number(match[3]);
    // This download's dates include day 24, so the first field is the month.
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return Date.UTC(year, month - 1, day, Number(match[4]), Number(match[5]), Number(match[6]));
    }
  }
  match = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (match) {
    return Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6]),
    );
  }
  match = text.match(/^(\d{4})\/(\d{2})\/(\d{2})[ T](\d{1,2}):(\d{2}):(\d{2})/);
  if (match) {
    return Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
      Number(match[6]),
    );
  }
  return null;
}
