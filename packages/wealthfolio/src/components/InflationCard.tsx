// Yield after tax against the inflation rate the user assumes for a currency (never looked up).
import { Button, Card, CardContent, CardHeader, CardTitle, Progress } from '@wealthfolio/ui';
import { realYield, type Decimal } from '@fructus/engine';

/** Is the money keeping up with prices? Yield after tax against the inflation you assume, in large figures. */
export function InflationCard({ currency, yieldPct, inflationPct, onSet }: {
  currency: string; yieldPct: Decimal; inflationPct?: number; onSet: () => void;
}) {
  const y = yieldPct.toDecimalPlaces(2);
  if (inflationPct === undefined) {
    return (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
          <div>
            <div className="text-muted-foreground text-sm">Against inflation · {currency}</div>
            <div className="text-2xl font-semibold tabular-nums">{y.toString()}% <span className="text-muted-foreground text-base font-normal">a year after tax</span></div>
            <div className="text-muted-foreground text-sm">Is that keeping up with prices? Enter the inflation you assume to see what is left.</div>
          </div>
          <Button onClick={onSet}>Set inflation for {currency}</Button>
        </CardContent>
      </Card>
    );
  }
  const real = realYield(yieldPct, inflationPct).toDecimalPlaces(2);
  const losing = real.isNegative();
  const top = Math.max(y.toNumber(), inflationPct, 0.01);
  return (
    <Card className={losing ? 'border-destructive' : undefined}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-2">
        <div>
          <CardTitle className="text-base">Against inflation · {currency}</CardTitle>
          <p className={`text-sm font-medium ${losing ? 'text-destructive' : 'text-success'}`}>
            {losing ? `Losing ${real.abs().toString()}% a year to inflation` : `Keeping ahead of inflation by ${real.toString()}% a year`}
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={onSet}>Change inflation</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className="text-muted-foreground text-sm">Yield after tax</div>
            <div className="text-2xl font-semibold tabular-nums">{y.toString()}%</div>
          </div>
          <div>
            <div className="text-muted-foreground text-sm">Inflation (yours)</div>
            <div className="text-2xl font-semibold tabular-nums">{inflationPct}%</div>
          </div>
          <div>
            <div className="text-muted-foreground text-sm">After inflation</div>
            <div className={`text-2xl font-semibold tabular-nums ${losing ? 'text-destructive' : 'text-success'}`}>{real.toString()}%</div>
          </div>
        </div>
        <div className="space-y-2">
          {([['Yield', y.toNumber()], ['Inflation', inflationPct]] as const).map(([label, v]) => (
            <div key={label} className="flex items-center gap-3 text-xs">
              <span className="text-muted-foreground w-20 shrink-0">{label}</span>
              <Progress value={(Math.max(0, v) / top) * 100} className="h-2" aria-label={`${label} ${v}%`} />
            </div>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">Average over your {currency} terms, weighted by principal; compounding and tax withheld counted. (1 + yield) ÷ (1 + inflation) − 1.</p>
      </CardContent>
    </Card>
  );
}
