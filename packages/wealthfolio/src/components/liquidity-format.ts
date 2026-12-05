// Shared presentation of liquidity figures: the three classes' labels and colours, percentages, and month labels.
import type { LiquidityClass } from '@fructus/engine';

// Colours come from Wealthfolio's own utility classes and theme variables, so light and dark follow the host.
export const CLASS: Record<LiquidityClass, { label: string; bg: string; what: string }> = {
  available: { label: 'Available', bg: 'bg-success', what: 'can be taken out now without cost' },
  restricted: { label: 'Restricted', bg: 'bg-warning', what: 'can be taken out at a cost or after notice' },
  locked: { label: 'Locked', bg: 'bg-destructive', what: 'can’t be taken out before maturity' }
};

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
export const monthLabel = (d: string, withYear: boolean) =>
  new Intl.DateTimeFormat(undefined, { month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
/** An axis tick: "Mar", or "Jan ’27" where the year changes (short, and never read as a day). */
export const tickLabel = (d: string, withYear: boolean) => `${monthLabel(d, false)}${withYear ? ` ’${d.slice(2, 4)}` : ''}`;
