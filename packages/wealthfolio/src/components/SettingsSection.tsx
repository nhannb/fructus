// The building blocks of Settings → General: a titled section, and a row with its label on the left and one control of
// a fixed width on the right, so that every list of inputs (per account, per currency) lines up the same way.
import { Label } from '@wealthfolio/ui';
import type { ReactNode } from 'react';

export function SettingsSection({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t pt-4 first:border-t-0 first:pt-0">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold">{title}</h3>
        {description && <p className="text-muted-foreground text-xs">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** One setting: label (and an optional hint under it) on the left, the control on the right at a fixed width. */
export function SettingsRow({ id, label, hint, children }: { id?: string; label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <Label htmlFor={id} className="block truncate font-normal">{label}</Label>
        {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      </div>
      <div className="w-40 shrink-0">{children}</div>
    </div>
  );
}
