# Transaction model

This page explains how money and interest are represented, which records Fructus reads and writes in Wealthfolio, and
how Fructus avoids counting money twice. The [domain model](domain-model.md) lists who owns each object.

## Principles

1. **Wealthfolio keeps the only ledger.** Balances, deposits, withdrawals and interest received are Wealthfolio
   activities on Wealthfolio accounts. Fructus keeps no balance of its own.
2. **A term is a contract record, not a transaction.** Adding, editing, renewing or deleting a term moves no money and
   creates, changes or deletes no Wealthfolio activity.
3. **Fructus writes one kind of record, on request.** The only record Fructus can create in Wealthfolio is an
   INTEREST activity for an interest payment that is due, and only when the user enables recording and presses
   **Record**. Fructus has no code path that updates or deletes an activity, creates any other activity type, moves
   money between accounts or sets a balance. The add-on's manifest does not request those permissions, so Wealthfolio
   would refuse such a call.
4. **Projections are never transactions.** Expected and accrued interest are never written anywhere. Interest is
   counted in Wealthfolio's net worth only once an INTEREST activity exists.
5. **A charge is not interest.** Early-withdrawal penalties are reported apart from interest and are never recorded as
   negative interest.

## How the money in a term is represented

The user records the deposit's money in Wealthfolio, in whichever way matches their records, for example:

- a Wealthfolio cash account per bank, whose balance includes the deposit; or
- a cash account per deposit.

The user then records the term in Fructus **on that account**. Fructus reads the account's latest balance and checks
that the principal of the terms on it does not exceed the balance ("fits" or "more than the balance"). Fructus does not
require a separate DEPOSIT activity for the principal, does not create one, and does not check that one exists.

Because the principal is part of the account balance before Fructus sees it, and Fructus never adds it again, a term's
principal is not counted as new money or as income.

## Received interest

An interest payment is **received** when an INTEREST activity on the term's account matches it. The add-on matches
activities to payments that are due, or due within the next 7 days (`matchPayments` in
`packages/wealthfolio/src/lib/matching.ts`):

- the activity is on the same account;
- its date is from 7 days before to 31 days after the payment date;
- among the candidates, the activity whose amount is closest to the payment's net or gross amount is chosen (some
  users record interest before tax, some after);
- each activity is matched to at most one payment, and payments are matched in date order.

An INTEREST activity can enter Wealthfolio in any way: typed by hand, imported from a bank statement, synchronised by
another tool, or created by Fructus's **Record**. Fructus treats all of them the same.

A payment with no match is **waiting** until it is more than *late-after* days (7 by default) past its date, and then
**late**.

## Recording interest (posting)

When **Offer to record interest** is on (Settings → General), a due payment that has no matching activity gets a
**Record** action. Recording a payment:

1. checks that the payment is due (its date is today or earlier), its gross amount is above 0, the account has a
   currency, and the posting log does not contain the payment;
2. searches the account's INTEREST activities for one already created for the payment, by its metadata reference or by
   its deterministic identifier, and adopts it instead of creating a second one;
3. otherwise creates one INTEREST activity with:
   - `activityDate`: the payment date;
   - `amount`: the gross interest; `tax`: the tax withheld, when above 0;
   - `currency`: the account's currency; `comment`: "Term deposit interest", followed by the term's value of the field that the deposit-insurance
     check groups by (Bank, by default), when set;
   - `id`: a UUID derived from the payment's key (see below);
   - `metadata.fructus`: the key, the term identifier, the period, and the rule identifier and version;
4. appends a record to the posting log (add-on storage key `postings`).

**Idempotency.** Each payment has a stable key, `<term id>:<payment date>`. Three guards prevent posting the same
payment twice: the posting log; the activity identifier, which is a version-8 UUID computed from the SHA-256 hash of
`fructus:interest:<key>`; and the `metadata.fructus.key` reference on the activity. The last two work even when the
posting log is lost or the add-on runs on another device. Whether Wealthfolio always honours a caller-supplied activity
identifier has not been verified against every Wealthfolio version; the metadata reference and the log guard
independently.

## Renewal and double counting

Renewal is described in [maturity and renewal](../user-guide/maturity-and-renewal.md). With respect to money:

- **Renew with interest** sets the new period's principal to the old principal plus the net interest of the ended
  period. The interest itself is counted once: as the INTEREST activity that records its receipt. The larger principal
  is a description of the new contract, not new income.
- **Renew principal** keeps the principal; the interest is assumed paid out, and is counted once, as its INTEREST
  activity.
- Neither renewal creates an activity. The user records the bank's interest payment in Wealthfolio (or with
  **Record**) as for any other payment.

Fructus has no performance or return-on-investment view, so no figure can count a renewed principal as a gain.

## Editing or removing Wealthfolio records

| Change in Wealthfolio | Effect in Fructus |
|---|---|
| An INTEREST activity is edited | Matching runs again on the next view; the payment may become unmatched, or match another activity. A payment that Fructus posted stays marked as paid through the posting log. |
| An INTEREST activity is deleted | The payment becomes unmatched (waiting or late) unless Fructus posted it, in which case the posting log still marks it as paid. |
| A cash account is archived or deleted | Its terms remain in add-on storage. They are listed under "Account not found (archived or deleted)" and are left out of liquidity figures, because their currency is unknown. |
| An account's balance changes | The coverage check and the cash outside terms change on the next view. |
| The base currency changes | Nothing changes; it was used only to suggest templates on the first visit. |
