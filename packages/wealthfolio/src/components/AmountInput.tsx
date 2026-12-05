// A money field. While you type it keeps your text; when you leave it, it shows the amount grouped by thousands
// ("8000000" → "8,000,000"). It always hands back the plain number as a string ("8000000"), so stored values and
// parsers never see the separators.
import { Input } from '@wealthfolio/ui';
import { useState, type ComponentProps } from 'react';

/** "8,000,000" / "8 000 000" / "8_000_000" → "8000000"; anything else is returned as typed (and fails a number check). */
export const parseAmount = (s: string) => s.replace(/[,\s_]/g, '');

/** Groups the whole part by thousands with commas; keeps the decimals as typed. Not a number: unchanged. */
export function formatAmount(s: string): string {
  const raw = parseAmount(s);
  if (!/^-?\d+(\.\d*)?$/.test(raw)) return s;
  const [int, frac] = raw.split('.');
  const sign = int.startsWith('-') ? '-' : '';
  const grouped = int.replace('-', '').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${grouped}${frac !== undefined ? `.${frac}` : ''}`;
}

type Props = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
  /** The amount, plain ("8000000") or grouped. */
  value: string;
  /** Called with the plain amount as typed, separators removed. */
  onChange: (value: string) => void;
};

export function AmountInput({ value, onChange, onFocus, onBlur, ...rest }: Props) {
  // The text being typed while the field has focus; null when it hasn't (then the value is shown grouped).
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <Input {...rest} type="text" inputMode="decimal" autoComplete="off" value={typing ?? formatAmount(value)}
      onFocus={(e) => { setTyping(formatAmount(value)); onFocus?.(e); }}
      onChange={(e) => { setTyping(e.target.value); onChange(parseAmount(e.target.value)); }}
      onBlur={(e) => { setTyping(null); onBlur?.(e); }} />
  );
}
