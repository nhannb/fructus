import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { interestEvents, postInterest, transactionIdOf, type PostingRecord } from '@fructus/engine';
import { toDeposit, type Term } from './engine.ts';
import { withPostings } from './matching.ts';
import { parsePostings, wealthfolioHost, type HostApi } from './host.ts';
import { templateOf } from './templates.ts';

const here = new URL('.', import.meta.url).pathname;
const SRC = join(here, '..');
const manifest = JSON.parse(readFileSync(join(here, '../../manifest.json'), 'utf8'));
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
const sources = files(SRC).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'));

test('invariant: the manifest asks to read activities and create them, nothing that changes or deletes', () => {
  const perms = new Map<string, string[]>(manifest.permissions.map((p: { category: string; functions: string[] }) => [p.category, p.functions]));
  assert.deepEqual(perms.get('activities'), ['search', 'create']);
  assert.deepEqual(perms.get('accounts'), ['getAll']);
  for (const [cat, fns] of perms)
    for (const fn of fns) assert.doesNotMatch(fn, /update|delete|remove|saveMany|import|transfer|link|set(?!tings)/i, `${cat}.${fn}`);
});

test('invariant: no code updates or deletes an activity, moves money, or changes an account; only host.ts creates', () => {
  for (const f of sources) {
    const src = readFileSync(f, 'utf8');
    assert.doesNotMatch(src, /activities\.(update|delete|saveMany|import|saveTransferPair|linkTransfer|unlinkTransfer)\b/, f);
    assert.doesNotMatch(src, /accounts\.(create|update|delete)\b/, f);
    if (!f.endsWith(join('lib', 'host.ts'))) assert.doesNotMatch(src, /activities\.create\b/, `${f} creates activities: only lib/host.ts may`);
  }
});

/** A stand-in for Wealthfolio's add-on API: just what the adapter may call. */
function fakeApi() {
  const created: Record<string, unknown>[] = [];
  const activities: { id: string; accountId: string; date: string; amount: string; metadata?: Record<string, unknown> }[] = [];
  const api = {
    accounts: {
      getAll: async () => [
        { id: 'a', name: 'Cash VND', currency: 'VND', accountType: 'CASH', isArchived: false },
        { id: 'b', name: 'Brokerage', currency: 'USD', accountType: 'SECURITIES', isArchived: false },
        { id: 'c', name: 'Old', currency: 'VND', accountType: 'CASH', isArchived: true }
      ]
    },
    activities: {
      search: async (page: number) => ({ data: page === 0 ? activities : [], meta: { totalRowCount: activities.length } }),
      create: async (x: Record<string, unknown>) => {
        if (activities.some((a) => a.id === x.id)) throw new Error('UNIQUE constraint failed: activities.id');
        created.push(x);
        const a = { id: (x.id as string) ?? `gen-${created.length}`, accountId: x.accountId as string, date: x.activityDate as string, amount: x.amount as string, metadata: x.metadata as Record<string, unknown> };
        activities.push(a);
        return a;
      }
    }
  } as unknown as HostApi;
  return { api, created, activities };
}

const term: Term = { id: 't1', accountId: 'a', amount: 100_000_000, rate: 5.5, start: '2026-06-01', months: 12, templateId: 'vn-maturity' };
const event = interestEvents(toDeposit(term, 'VND'), templateOf('vn-maturity').rules, { id: 'vn-maturity', version: 1 })[0];
const post = (api: HostApi, log: PostingRecord[] = []) =>
  postInterest(wealthfolioHost(api), { accountId: 'a', event, description: 'Term deposit interest, Bank A', today: '2027-06-02', now: '2027-06-02T08:00:00Z' }, log);

test('adapter: cash accounts only (no archived); interest read with the posting reference', async () => {
  const { api, activities } = fakeApi();
  const wf = wealthfolioHost(api);
  assert.deepEqual((await wf.getAccounts()).map((a) => a.id), ['a']);
  activities.push({ id: 'x', accountId: 'a', date: '2027-06-01', amount: '5500000', metadata: { fructus: { key: 't1:2027-06-01' } } });
  assert.equal((await wf.getInterestTransactions(['a']))[0].eventKey, 't1:2027-06-01');
});

test('adapter: posting creates one INTEREST activity, gross with tax, a deterministic id and the calculation behind it', async () => {
  const { api, created } = fakeApi();
  const rec = await post(api);
  assert.equal(created.length, 1);
  const a = created[0];
  assert.equal(a.activityType, 'INTEREST');
  assert.equal(a.id, transactionIdOf('t1:2027-06-01'));
  assert.equal(a.amount, '5500000');
  assert.equal(a.tax, undefined);
  assert.equal(a.currency, 'VND');
  assert.equal(a.activityDate, '2027-06-01');
  assert.deepEqual(a.metadata, { fructus: { key: 't1:2027-06-01', depositId: 't1', periodFrom: '2026-06-01', periodTo: '2027-06-01', rule: { id: 'vn-maturity', version: 1 } } });
  assert.equal(rec.hostTransactionId, a.id);
  assert.equal(rec.net, '5500000');
});

test('invariant: the same payment is never posted twice: refused by the log, adopted from Wealthfolio without a log', async () => {
  const { api, created } = fakeApi();
  const rec = await post(api);
  await assert.rejects(post(api, [rec]), /posted already/);
  const again = await post(api, []);
  assert.equal(again.adopted, true, 'a lost log: the activity is found by its id and adopted');
  assert.equal(created.length, 1);
});

test('posted payments count as paid; a bad log is dropped, not trusted', () => {
  const rec = { depositId: 't1', date: '2027-06-01', hostTransactionId: 'h1', net: '5500000' };
  const m = withPostings(new Map(), [rec], [term]);
  assert.equal(m.get('t1|2027-06-01')!.id, 'h1');
  assert.equal(withPostings(new Map(), [{ ...rec, depositId: 'gone' }], [term]).size, 0, 'a deleted term’s postings are ignored');
  assert.deepEqual(parsePostings('nope'), []);
  assert.deepEqual(parsePostings('[{"key":1},{"key":"k","hostTransactionId":"h"}]').length, 1);
});
