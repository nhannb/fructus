// Settings → General → Deposit insurance: the limit per bank for each currency the user's terms are in. The defaults
// (insurance.ts) show as placeholders; a figure typed here replaces one. Never looked up.
import { DEFAULT_INSURANCE } from '../lib/insurance.ts';
import { AmountInput } from './AmountInput.tsx';
import { SettingsRow } from './SettingsSection.tsx';

export function InsuranceSettings({ currencies, value, onChange, disabled }: {
  currencies: string[]; value?: Record<string, number>; onChange: (v: Record<string, number> | undefined) => void; disabled?: boolean;
}) {
  return currencies.map((c) => {
    const fallback = DEFAULT_INSURANCE[c];
    return (
      <SettingsRow key={c} id={`st-insured-${c}`} label={`Limit per bank, ${c}`}
        hint={value?.[c] !== undefined ? 'Your figure' : fallback !== undefined ? 'The add-on’s figure' : 'No figure: not checked'}>
        <AmountInput id={`st-insured-${c}`} disabled={disabled} placeholder={fallback !== undefined ? fallback.toLocaleString() : 'None'}
          value={value?.[c] !== undefined ? String(value[c]) : ''}
          onChange={(v) => {
            const next = { ...(value ?? {}) };
            if (v.trim() === '' || !(Number(v) >= 0)) delete next[c];
            else next[c] = Number(v);
            onChange(Object.keys(next).length ? next : undefined);
          }} />
      </SettingsRow>
    );
  });
}
