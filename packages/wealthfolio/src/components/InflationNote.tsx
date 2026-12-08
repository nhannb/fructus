// Yield after tax, with the inflation rate the user assumes for a currency (never looked up) as its benchmark: one
// item of the Liquidity summary, not a figure of its own.
import { realYield, type Decimal } from '@fructus/engine';

/** "Yield after tax 4.76% · vs your 3% inflation +1.71% a year", or a link to set the inflation to compare with. */
export function InflationNote({ yieldPct, inflationPct, onSet }: { yieldPct: Decimal; inflationPct?: number; onSet: () => void }) {
  const y = yieldPct.toDecimalPlaces(2);
  const link = (text: string) => <button type="button" className="hover:text-foreground underline" onClick={onSet}>{text}</button>;
  if (inflationPct === undefined) {
    return <span>Yield after tax <span className="text-foreground">{y.toString()}%</span> · {link('Compare with inflation')}</span>;
  }
  const real = realYield(yieldPct, inflationPct).toDecimalPlaces(2);
  const losing = real.isNegative();
  return (
    <span title="Average over your terms in this currency, weighted by principal, after tax: (1 + yield) ÷ (1 + inflation) − 1.">
      Yield after tax <span className="text-foreground">{y.toString()}%</span> · {link(`vs your ${inflationPct}% inflation`)}{' '}
      <span className={losing ? 'text-destructive' : 'text-success'}>{losing ? '' : '+'}{real.toString()}% a year</span>
    </span>
  );
}
