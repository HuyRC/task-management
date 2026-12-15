const pad = (number: number) => String(number).padStart(2, '0');

export function formatDateStr(year: number, monthIndex: number, day: number): string {
  return [year, pad(monthIndex + 1), pad(day)].join('-');
}

// An empty string clears the date. Only null represents invalid input.
export function parseManualDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return '';

  const yearFirst = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const match = yearFirst ?? value.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (!match) return null;

  const [, first, middle, last] = match;
  const year = Number(yearFirst ? first : last);
  const month = Number(middle);
  const day = Number(yearFirst ? last : first);

  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1) return null;
  if (day > new Date(year, month, 0).getDate()) return null;

  return formatDateStr(year, month - 1, day);
}
