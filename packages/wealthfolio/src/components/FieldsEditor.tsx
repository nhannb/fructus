// Settings → Fields: the custom fields every term has (label, type, options, shown as a column), in order.
// Custom fields are descriptive metadata: they never change a calculated figure.
import { Button, Checkbox, Icons, Input, Label } from '@wealthfolio/ui';
import { fieldId, type FieldDef, type FieldType } from '../lib/settings.ts';
import { Select } from './RulesFields.tsx';

const TYPES: [FieldType, string][] = [['text', 'Text'], ['number', 'Number'], ['date', 'Date'], ['choice', 'Choice list']];

export function FieldsEditor({ fields, onChange }: { fields: FieldDef[]; onChange: (f: FieldDef[]) => void }) {
  const upd = (i: number, patch: Partial<FieldDef>) => onChange(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: number) => {
    const xs = [...fields];
    [xs[i], xs[i + d]] = [xs[i + d], xs[i]];
    onChange(xs);
  };
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Your fields</h3>
        <Button size="sm" variant="outline"
          onClick={() => onChange([...fields, { id: fieldId('New field', fields), label: 'New field', type: 'text', column: false }])}>
          <Icons.Plus className="me-1 h-4 w-4" />Add field
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">Every term has these. Deleting a field hides its values; they stay stored with the terms.</p>
      {fields.map((f, i) => (
        <div key={f.id} className="flex flex-wrap items-end gap-2 rounded-md border p-2">
          <div className="min-w-32 flex-1 space-y-1">
            <Label htmlFor={`fd-${f.id}`}>Label</Label>
            <Input id={`fd-${f.id}`} value={f.label} onChange={(e) => upd(i, { label: e.target.value })} />
          </div>
          <div className="w-32 space-y-1">
            <Label htmlFor={`fd-${f.id}-type`}>Type</Label>
            <Select id={`fd-${f.id}-type`} value={f.type} options={TYPES} onChange={(type) => upd(i, { type })} />
          </div>
          {f.type === 'choice' && (
            <div className="min-w-40 flex-1 space-y-1">
              <Label htmlFor={`fd-${f.id}-opt`}>Choices (comma-separated)</Label>
              <Input id={`fd-${f.id}-opt`} defaultValue={(f.options ?? []).join(', ')}
                onBlur={(e) => upd(i, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
            </div>
          )}
          <label className="flex h-9 items-center gap-2 text-sm">
            <Checkbox checked={f.column} onCheckedChange={(column: boolean) => upd(i, { column })} />Column
          </label>
          <Button size="sm" variant="ghost" disabled={i === 0} aria-label="Move up" onClick={() => move(i, -1)}><Icons.ArrowUp className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" disabled={i === fields.length - 1} aria-label="Move down" onClick={() => move(i, 1)}><Icons.ArrowDown className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" aria-label="Delete field" onClick={() => onChange(fields.filter((_, j) => j !== i))}><Icons.Trash className="h-4 w-4" /></Button>
        </div>
      ))}
    </section>
  );
}
