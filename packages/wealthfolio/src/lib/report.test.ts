// Report a problem (report.ts): details without personal data, and the link to the bug report form.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import manifest from '../../manifest.json' with { type: 'json' };
import type { Term } from './engine.ts';
import { reportDetails, reportUrl } from './report.ts';

const env = { sdkVersion: '3.13.1', userAgent: 'Test/1.0' };
const t: Term = { id: 't1', accountId: 'acc-private', templateId: 'us-cd', fields: { bank: 'My Bank' }, amount: 12_345, rate: 4.2, start: '2026-01-01', months: 12 };

test('report details: versions, environment and built-in templates; nothing personal', () => {
  const terms = [t, { ...t, id: 't2', templateId: 'own-secret-name' }, { ...t, id: 't3', templateId: 'de-festgeld' }, { ...t, id: 't4', templateId: 'us-cd' }];
  const d = reportDetails(terms, env);
  assert.equal(d, [
    `Add-on: ${manifest.version}`,
    'Wealthfolio SDK: 3.13.1',
    'User agent: Test/1.0',
    'Terms: 4',
    'Built-in templates in use: de-festgeld, us-cd'
  ].join('\n'));
  for (const secret of ['My Bank', '12345', '12,345', 'acc-private', 'own-secret-name', '4.2']) assert.ok(!d.includes(secret), secret);
  assert.match(reportDetails([], env), /Built-in templates in use: none/);
  assert.ok(!reportDetails([], env).includes('Error:'), 'no error line without an error');
  assert.match(reportDetails([], { ...env, error: 'storage failed' }), /\nError: storage failed$/);
});

test('report link: the bug report form on the repository, with the details filled in', () => {
  const url = new URL(reportUrl('Add-on: 1\nLine & two'));
  assert.equal(`${url.origin}${url.pathname}`, `${manifest.repository}/issues/new`);
  assert.equal(url.searchParams.get('template'), 'bug_report.yml');
  assert.equal(url.searchParams.get('version'), manifest.version);
  assert.equal(url.searchParams.get('environment'), 'Add-on: 1\nLine & two');
});
