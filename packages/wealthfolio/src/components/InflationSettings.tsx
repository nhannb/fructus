// Settings → General: the inflation rate the user assumes for each currency their terms are in, for the yield after
// inflation in the Liquidity view. Never looked up.
import { Input, Label } from '@wealthfolio/ui';

export function InflationSettings({ currencies, value, onChange }: {
  currencies: string[]; value?: Record<string, number>; onChange: (v: Record<string, number> | undefined) => void;
}) {
  if (!currencies.length) return null;
  return (
    <div className="space-y-1">
      <Label>Inflation you assume (% a year)</Label>
      <div className="flex flex-wrap gap-3">
        {currencies.map((c) => (
          <label key={c} className="flex items-center gap-2 text-sm">
            <span className="w-10">{c}</span>
            <Input type="number" step="0.1" min="-50" max="100" className="w-24" placeholder="—" aria-label={`Inflation for ${c}`}
              value={value?.[c] ?? ''}
              onChange={(e) => {
                const next = { ...(value ?? {}) };
                const v = e.target.value.trim();
                if (v === '' || !Number.isFinite(Number(v))) delete next[c];
                else next[c] = Math.max(-50, Math.min(100, Number(v)));
                onChange(Object.keys(next).length ? next : undefined);
              }} />
          </label>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">
        For the yield after inflation in Liquidity. Use your own figure or the latest official one; the add-on looks nothing up.
      </p>
    </div>
  );
}
