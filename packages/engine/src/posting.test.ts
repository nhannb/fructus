import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculate, canPost, hex, interestEvents, postInterest, PostingError, schedule, sha256, transactionIdOf, uuidFromName,
  type Deposit, type FinancialHostAdapter, type HostCapabilities, type HostInterestTransaction, type InterestTransactionInput,
  type PostingRecord, type Rules
} from './index.ts';

const VN: Rules = { compounding: 'simple', dayCount: 'act365', payout: 'quarterly', taxPct: 0, early: { kind: 'penaltyMonths', months: 12 } };
const d: Deposit = { id: 'd1', principal: 100_000_000, ratePct: 5.5, start: '2026-06-01', months: 12, currency: 'VND' };
const ALL: HostCapabilities = {
  readAccounts: true, readTransactions: true, createInterestTransactions: true, storeData: true, transactionReferences: true, clientTransactionIds: true
};

/** A host that records every call. It only has the methods the contract has. */
function fakeHost(caps: Partial<HostCapabilities> = {}, existing: HostInterestTransaction[] = []) {
  const calls: string[] = [];
  const created: InterestTransactionInput[] = [];
  const adapter: FinancialHostAdapter = {
    host: 'fake',
    capabilities: { ...ALL, ...caps },
    async getAccounts() {
      calls.push('getAccounts');
      return [{ id: 'a', name: 'Cash', currency: 'VND' }];
    },
    async getInterestTransactions() {
      calls.push('getInterestTransactions');
      return existing;
    },
    async createInterestTransaction(input) {
      calls.push('createInterestTransaction');
      created.push(input);
      return { id: input.transactionId ?? `host-${created.length}` };
    }
  };
  return { adapter, calls, created };
}

const events = interestEvents(d, VN, { id: 'vn-maturity', version: 1 });
const post = (adapter: FinancialHostAdapter, i: number, log: PostingRecord[] = [], today = '2027-06-02') =>
  postInterest(adapter, { accountId: 'a', event: events[i], description: 'Term deposit interest', today, now: '2027-06-02T00:00:00Z' }, log);

test('sha256 and deterministic ids', () => {
  assert.equal(hex(sha256('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(hex(sha256('')), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(hex(sha256('a'.repeat(1000))).length, 64);
  assert.equal(uuidFromName('x'), uuidFromName('x'));
  assert.notEqual(uuidFromName('x'), uuidFromName('y'));
  assert.match(transactionIdOf('d1:2026-09-01'), /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test('events: one per payment, keyed by deposit and date, with the rule version', () => {
  assert.deepEqual(events.map((e) => e.key), ['d1:2026-09-01', 'd1:2026-12-01', 'd1:2027-03-01', 'd1:2027-06-01']);
  assert.equal(events[0].gross.toString(), '1386301');
  assert.deepEqual(events[0].rule, { id: 'vn-maturity', version: 1 });
  assert.equal(events[0].periodFrom, '2026-06-01');
});

test('invariant: previewing creates nothing (calculate, schedule and events have no host)', async () => {
  const { adapter, calls } = fakeHost();
  calculate(d, VN, '2027-06-02');
  schedule(d, VN);
  interestEvents(d, VN);
  assert.equal(calls.length, 0);
  assert.ok(adapter);
});

test('invariant: expected and accrued interest are never posted: an event is payable only once its date has come', async () => {
  const { adapter, created } = fakeHost();
  await assert.rejects(post(adapter, 3, [], '2027-05-31'), (e: PostingError) => e.reason === 'not-payable-yet');
  assert.equal(created.length, 0);
  assert.equal(canPost(events[0], [], '2026-09-01').ok, true, 'payable on its date');
});

test('invariant: the same interest event cannot be posted twice', async () => {
  const { adapter, created } = fakeHost();
  const rec = await post(adapter, 0);
  assert.equal(rec.hostTransactionId, transactionIdOf('d1:2026-09-01'), 'created with the deterministic id');
  assert.equal(rec.gross, '1386301');
  assert.deepEqual(rec.rule, { id: 'vn-maturity', version: 1 });
  await assert.rejects(post(adapter, 0, [rec]), (e: PostingError) => e.reason === 'already-posted');
  assert.equal(created.length, 1);
});

test('a transaction already in the host for the event is adopted, not created again (lost log, another device)', async () => {
  const byId = fakeHost({}, [{ id: transactionIdOf('d1:2026-09-01'), accountId: 'a', date: '2026-09-01', amount: '1386301' }]);
  const rec = await post(byId.adapter, 0);
  assert.equal(rec.adopted, true);
  assert.equal(byId.created.length, 0);
  const byRef = fakeHost({ clientTransactionIds: false }, [{ id: 'other', accountId: 'a', date: '2026-09-01', amount: '1386301', eventKey: 'd1:2026-09-01' }]);
  assert.equal((await post(byRef.adapter, 0)).hostTransactionId, 'other');
  assert.equal(byRef.created.length, 0);
});

test('capabilities: a host that cannot take interest transactions is refused; one without ids still posts', async () => {
  await assert.rejects(post(fakeHost({ createInterestTransactions: false }).adapter, 0), (e: PostingError) => e.reason === 'unsupported');
  const noIds = fakeHost({ clientTransactionIds: false, readTransactions: false });
  assert.equal((await post(noIds.adapter, 0)).hostTransactionId, 'host-1');
  assert.equal(noIds.created[0].transactionId, undefined);
});

test('invariant: only positive interest is posted; a penalty never becomes negative interest', () => {
  const zero = interestEvents({ ...d, ratePct: 0 }, VN)[0];
  assert.equal(canPost(zero, [], '2027-01-01').ok, false);
  // The early-withdrawal figure can be below 0 (a penalty), but it is not an event: events come from the schedule only.
  assert.ok(calculate(d, VN, '2026-07-01').earlyWithdrawal.net.isNegative());
  assert.ok(interestEvents(d, VN).every((e) => e.gross.isPositive()));
  assert.equal(canPost({ ...events[0], currency: 'XXX' }, [], '2027-01-01').ok, false, 'no currency, no posting');
});

test('invariant: the adapter contract has no way to change or delete a transaction or move money', () => {
  const { adapter } = fakeHost();
  const methods = Object.keys(adapter).filter((k) => typeof (adapter as unknown as Record<string, unknown>)[k] === 'function');
  assert.deepEqual(methods.sort(), ['createInterestTransaction', 'getAccounts', 'getInterestTransactions']);
});
