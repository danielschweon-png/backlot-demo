// Dates are YYYY-MM-DD strings. All arithmetic is in UTC, and every range includes both end days.
const DAY = 86400000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const toDay = (s) => Date.parse(`${s}T00:00:00Z`) / DAY;
export const fromDay = (n) => new Date(n * DAY).toISOString().slice(0, 10);
export const addDays = (s, n) => fromDay(toDay(s) + n);
export const daysInclusive = (start, end) => toDay(end) - toDay(start) + 1;

/** The shared days of two inclusive ranges, or null when they never meet. */
export function overlapOf(a, b) {
  const start = a.start > b.start ? a.start : b.start;
  const end = a.end < b.end ? a.end : b.end;
  return start <= end ? { start, end } : null;
}

export function formatDate(s, { short = false, year = true } = {}) {
  const [y, m, d] = s.split('-').map(Number);
  const month = short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1];
  return `${month} ${d}${year ? `, ${y}` : ''}`;
}

export function formatRange({ start, end }, { short = false } = {}) {
  if (start === end) return formatDate(start, { short });
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDate(start, { short, year: !sameYear })} to ${formatDate(end, { short })}`;
}
