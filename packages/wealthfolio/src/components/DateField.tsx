// Wealthfolio's own date picker (the kit's DatePickerInput) for a calendar day. The add-on keeps days as YYYY-MM-DD;
// the picker works in Date objects, so days go in and out through local midnight and never shift with the time zone.
import { DatePickerInput } from '@wealthfolio/ui';

const toDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const toDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function DateField({ value, onChange, label, className, disabled }: {
  value: string;
  /** The day picked, or '' when the field is cleared. */
  onChange: (day: string) => void;
  /** The field's accessible name (the picker isn't a plain input a <label for> can point at). */
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <DatePickerInput aria-label={label} className={className} disabled={disabled}
      value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? toDate(value) : undefined}
      onChange={(d) => onChange(d ? toDay(d) : '')} />
  );
}
