// Settings → General → Inflation: the rate the user assumes for each currency their terms are in, for the yield after
// inflation in the Liquidity view. Never looked up.
import { Input } from '@wealthfolio/ui';
import { SettingsRow } from './SettingsSection.tsx';

export function InflationSettings({ currencies, value, onChange }: {
  currencies: string[]; value?: Record<string, number>; onChange: (v: Record<string, number> | undefined) => void;
}) {
  return currencies.map((c) => (
    <SettingsRow key={c} id={`st-inflation-${c}`} label={`${c}, % a year`}>
      <Input id={`st-inflation-${c}`} type="number" step="0.1" min="-50" max="100" placeholder="Not set"
        value={value?.[c] ?? ''}
        onChange={(e) => {
          const next = { ...(value ?? {}) };
          const v = e.target.value.trim();
          if (v === '' || !Number.isFinite(Number(v))) delete next[c];
          else next[c] = Math.max(-50, Math.min(100, Number(v)));
          onChange(Object.keys(next).length ? next : undefined);
        }} />
    </SettingsRow>
  ));
}
