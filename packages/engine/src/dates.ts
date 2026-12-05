// Calendar dates as YYYY-MM-DD strings, worked in UTC so no time zone shifts a day.

const DAY = 86_400_000;
const utc = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isDate = (d: unknown): d is string =>
  typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && iso(utc(d)) === d;

export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / DAY);
export const addDays = (d: string, n: number) => iso(utc(d) + n * DAY);

/** The same day n months later, or that month's last day when it has none (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(d: string, n: number): string {
  const y = +d.slice(0, 4);
  const m = +d.slice(5, 7) - 1 + n;
  const day = +d.slice(8, 10);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return iso(Date.UTC(y, m, Math.min(day, last)));
}

/** Today in a time zone (the browser's by default). */
export const today = (timeZone?: string) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());

/** An activity's day: Wealthfolio stores local midnight as a UTC instant, so read it back in the local zone. */
export function dayOf(x: string | Date, timeZone?: string): string {
  if (typeof x === 'string' && isDate(x)) return x;
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(x));
}
