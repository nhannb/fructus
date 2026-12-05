// The first-visit card: which country's templates the list shows, guessed from the base currency, to keep or change.
import { Button, Card, CardContent } from '@wealthfolio/ui';
import type { DepositsData } from '../hooks/useDeposits.ts';
import { COUNTRIES, guessCountry } from '../lib/templates.ts';

/** First visit: the templates picked from the base currency's country, to keep or change. */
export function FirstVisit({ data, onKeep, onChange }: { data: DepositsData; onKeep: () => void; onChange: () => void }) {
  const g = guessCountry(data.baseCurrency);
  const country = data.settings.selection.countries[0];
  return (
    <Card className="mb-4">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          {country
            ? <>Showing templates for <strong>{COUNTRIES[country]}</strong>{g.sure ? `, from your base currency (${data.baseCurrency})` : `: a guess from ${data.baseCurrency}, which several countries use`}. Add other countries, or single templates, any time.</>
            : <>Showing templates for every country. Pick yours in the Rules tab to keep the list short.</>}
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={onChange}>Change</Button>
          <Button size="sm" onClick={onKeep}>Keep</Button>
        </div>
      </CardContent>
    </Card>
  );
}
