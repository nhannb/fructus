// Settings → General: the deposit-insurance limit per bank for each currency the user's terms are in. The defaults
// (insurance.ts) show as placeholders; a figure typed here replaces one. Never looked up.
import { Label } from '@wealthfolio/ui';
import { DEFAULT_INSURANCE } from '../lib/insurance.ts';
import { AmountInput } from './AmountInput.tsx';

export function InsuranceSettings({ currencies, value, onChange, disabled }: {
  currencies: string[]; value?: Record<string, number>; onChange: (v: Record<string, number> | undefined) => void; disabled?: boolean;
}) {
  if (!currencies.length) return null;
  return (
    <div className="space-y-1">
      <Label>Deposit insurance per bank</Label>
      <div className="flex flex-wrap gap-3">
        {currencies.map((c) => (
          <label key={c} className="flex items-center gap-2 text-sm">
            <span className="w-10">{c}</span>
            <AmountInput id={`st-insured-${c}`} className="w-36" disabled={disabled} aria-label={`Insured limit per bank in ${c}`}
              placeholder={DEFAULT_INSURANCE[c] !== undefined ? DEFAULT_INSURANCE[c].toLocaleString() : 'No limit'}
              value={value?.[c] !== undefined ? String(value[c]) : ''}
              onChange={(v) => {
                const next = { ...(value ?? {}) };
                if (v.trim() === '' || !(Number(v) >= 0)) delete next[c];
                else next[c] = Number(v);
                onChange(Object.keys(next).length ? next : undefined);
              }} />
          </label>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">
        Principal plus interest earned, per bank, above this shows a warning. The figures shown are each country&apos;s
        scheme as the add-on knows it; check your own and type it to replace one. Leave a box empty for the default.
      </p>
    </div>
  );
}
