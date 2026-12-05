// The overview cards: principal in terms, interest earned so far and interest at maturity, one line per currency.
import { AmountDisplay, Card, CardContent, CardHeader, CardTitle } from '@wealthfolio/ui';

/** In terms, earned so far, at maturity: one line per currency in each card (amounts in two currencies do not add up). */
export function SummaryCards({ totals }: { totals: Map<string, { inTerms: number; earned: number; atMaturity: number }> }) {
  const items: [string, 'inTerms' | 'earned' | 'atMaturity'][] = [['In terms', 'inTerms'], ['Earned so far', 'earned'], ['At maturity', 'atMaturity']];
  return (
    <>
      {items.map(([label, k]) => (
        <Card key={label}>
          <CardHeader className="pb-2"><CardTitle className="text-muted-foreground text-sm font-normal">{label}</CardTitle></CardHeader>
          <CardContent className="space-y-0.5">
            {[...totals].map(([ccy, s]) => (
              <div key={ccy} className={totals.size > 1 ? 'text-base font-semibold' : 'text-lg font-semibold md:text-xl'}>
                <AmountDisplay value={s[k]} currency={ccy} />
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </>
  );
}
