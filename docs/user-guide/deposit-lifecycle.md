# Deposit lifecycle

This page explains the complete life of a fixed-term deposit in Fructus, from creation to maturity, renewal or
early termination. For each scenario it states whether Fructus supports it directly, supports it by a manual step, or
does not support it. Terms are defined in the [terminology](../concepts/terminology.md).

## Statuses

The add-on derives a term's status each time it shows the term. The status is never stored: it follows from the
term's dates, today's date, and the INTEREST activities in Wealthfolio. The status names below are the source code's
names (`Status` in `packages/wealthfolio/src/lib/matching.ts`), followed by the label that the add-on displays.

| Status | Label | Condition |
|---|---|---|
| `upcoming` | Not started | Today is before the start date. |
| `running` | Running | Today is on or after the start date and before the maturity date. |
| `waiting` | Due: waiting for interest | Today is on or after the maturity date, no INTEREST activity matches the final payment, and the maturity date is at most *late-after* days ago (7 by default). |
| `late` | Due: no interest recorded | As `waiting`, but the maturity date is more than *late-after* days ago. |
| `paid` | Paid | Today is on or after the maturity date and an INTEREST activity matches the final payment (or Fructus posted it). |

The engine's calculation result uses three coarser states: `upcoming`, `running` and `matured`. The add-on's
`waiting`, `late` and `paid` are the three cases of `matured`.

A term leaves the active list when the user **closes** or **deletes** it. Closing archives the term and its renewal
history; it remains available in **Archive**, outside active calculations. Fructus has no stored "matured" state: a
matured term stays active, with status `waiting`, `late` or `paid`, until the user renews, closes or deletes it.

## State-transition diagram

```mermaid
stateDiagram-v2
  [*] --> upcoming : Add term, start date in the future
  [*] --> running : Add term, start date today or earlier
  upcoming --> running : start date reached
  running --> waiting : maturity date reached, no matching interest
  running --> paid : maturity date reached, matching interest exists
  waiting --> late : late-after days pass
  waiting --> paid : interest activity matched or recorded
  late --> paid : interest activity matched or recorded
  waiting --> running : Renew
  late --> running : Renew
  paid --> running : Renew
  waiting --> archived : Close the term
  late --> archived : Close the term
  paid --> archived : Close the term
  upcoming --> [*] : Delete
  running --> [*] : Delete
  state archived {
    [*] --> closed
    closed --> running : Reopen
    closed --> [*] : Delete permanently
  }
```

Reading the diagram: a term starts as `upcoming` or `running`, depending on its start date. At the maturity date it
becomes `paid` if the bank's interest is already in Wealthfolio, and `waiting` otherwise; after the late-after period
without interest it becomes `late`. A matched or recorded INTEREST activity moves it to `paid`. From any of the three
due statuses, **Renew** starts a new period on the same record (the term becomes `running` again; it can become due
again at once if the new period has also ended), and **Close the term** moves the record and renewal history to
**Archive**. **Reopen** restores an archived term to the active list; **Delete permanently** removes its add-on record.
**Delete** removes an active record in any status; the diagram shows it only for statuses in which Close is not offered.

## 1. Normal lifecycle

The normal lifecycle covers a deposit that is kept to maturity and paid out.

```mermaid
sequenceDiagram
  actor User
  participant Addon as Fructus add-on
  participant Engine as Fructus engine
  participant WF as Wealthfolio
  User->>Addon: Add term: product, account, amount, rate, start, months
  Addon->>Engine: calculate (validation and projection)
  Engine-->>Addon: maturity date, expected interest, or errors
  User->>Addon: Save
  Addon->>WF: storage.set("terms") with the rule snapshot
  loop Every view while running
    Addon->>Engine: calculate as of today
    Engine-->>Addon: accrued and expected interest
  end
  Note over Addon: Maturity date reached: status waiting
  User->>WF: Record the bank's interest (by hand, import or sync)
  Addon->>WF: activities.search INTEREST
  WF-->>Addon: the activity
  Note over Addon: Activity matched: status paid
  User->>Addon: Renew or close
```

1. **Select a product type.** In **Add term**, step 1 (*Choose a product*), the user selects a template, such as
   "Term deposit, interest at maturity", or *Rules of its own* for Custom rules.
2. **Select an interest rule.** The template brings its rule. Choosing Custom rules shows the rule fields instead.
3. **Enter the deposit details.** Step 2 (*Deposit details*): the account the deposit sits on (which fixes the
   currency), the amount (principal), the rate (% a year), the start date, the term in months, and the custom fields,
   such as Bank. Fructus has no separate institution field: the bank is a custom field. There is no maturity-date
   field: the maturity date is always the start date plus the term length.
4. **Validate.** The add-on refuses the term, with a message per field, when the account is missing, the amount is not
   above 0, the rate is not from 0 to below 100, the start is not a calendar date, the term is not 1 to 600 whole
   months, or a custom field's value does not match its type.
5. **Create the term.** Step 3 (*Review and save*) shows the maturity date, interest at maturity, tax and maturity
   value. Saving stores the term with a snapshot of its template's rules. The principal is recorded as the term's
   amount; no money moves and no Wealthfolio activity is created.
6. **Accrue interest.** Every time the page is shown, the engine calculates accrued interest up to today from the
   term's snapshot. Accrued interest is a projection; nothing is stored.
7. **Review expected and accrued interest.** The table shows *Earned* (accrued, net of tax) and *At maturity*
   (expected, net of tax) per term, and totals per currency.
8. **Reach maturity.** On the maturity date the status becomes `waiting` (or `paid`).
9. **Present the maturity outcome.** The term shows its final payment and the **Renew…** action.
10. **Record interest received and tax withheld.** The bank's payment is recorded in Wealthfolio as an INTEREST
    activity: by hand, by import or sync, or, when **Offer to record interest** is on, with the term's **Record
    interest** action, which records the gross amount and the tax withheld. The add-on matches the activity to the
    payment and shows the term as `paid`.
11. **Close or continue.** The user chooses **Renew or close…**: renew (section 2) or close the term (section 1.1).

### 1.1 Maturity date versus payment

Reaching the maturity date and receiving the payment are separate events. Fructus marks the first from the calendar
and the second only from an INTEREST activity. A bank can pay a day late, pay on the next business day, or pay an
amount that differs from the projection; Fructus accepts an activity from 7 days before to 31 days after the payment
date and picks the one closest in amount. A payment that has not arrived after the late-after period is flagged above
the term list ("A payment is past due with no interest recorded").

**Closing** a term (**Renew or close…** → **Close the term**) archives its record with the closing date and final
interest (actual when matched to Wealthfolio, otherwise estimated). The term leaves active calculations and exports,
but it remains in **Archive**. Its interest stays matched to it, so it is never counted for another term on the
account. Wealthfolio activities and balances are unchanged.

**Archive** lists closed terms by the year they were closed, newest first. Each card is titled by the term's bank
(the first column field) and shows the interest earned over all its periods. Below, every period the term ran, the
closed one last: its dates, rate and principal, its interest (paid, projected when no payment was matched, or not
recorded) and whether it went into the next period's principal. The rules are shown for the first period and
wherever they changed. **Reopen** returns the term to the active list; **Delete permanently…**, in the card's menu,
removes it from the add-on after a confirmation.

## 2. Renewal scenarios

**Renew or close…** offers a new rate and term length (defaulting to the old ones) and three actions. A renewal keeps
the same term record: the new period starts on the old maturity date, the ended period is appended to the term's
history, and the rule snapshot is kept.

```mermaid
flowchart TD
  A[Term is due: waiting, late or paid] --> B{What does the bank do?}
  B -->|Rolls over principal and interest| C[Renew with interest]
  B -->|Rolls over principal, pays interest out| D[Renew principal]
  B -->|Pays everything out| E[Close the term]
  B -->|Pays out, and a new deposit is opened| F[Close the term, then Add term]
  C --> G[New period: principal + net interest, from the old maturity date]
  D --> H[New period: same principal, from the old maturity date]
  E --> I[Archived with closing date and interest]
  F --> J[New term with its own snapshot of the current template version]
```

| Scenario | Support | How to represent it | Effect on figures |
|---|---|---|---|
| Principal and interest both renewed | Direct | **Renew with interest** | New principal = old principal + the final payment's interest: the amount of the matched INTEREST activity when one matched (so record it net of tax if the bank added the net amount), otherwise the projected net interest. |
| Principal renewed, interest paid out | Direct | **Renew principal** | New principal = old principal. |
| Principal and interest paid out, no renewal | Direct | **Close the term** | The record and renewal history are archived, outside active calculations. |
| A new deposit after maturity | Manual | **Close the term**, then **Add term** | The new term is independent and takes the current version of its template's rules. The old term remains in Archive. |
| Automatic renewal by the bank | Manual | The user chooses **Renew with interest** or **Renew principal** when the term is due | Fructus does not renew anything by itself. Until the user acts, the term stays `waiting`, `late` or `paid` and accrues no further interest. |

**No double counting.** A renewal creates no Wealthfolio activity. The interest of the ended period is counted once,
as the INTEREST activity that records it. Under **Renew with interest**, the larger principal describes the new
contract; it is not income. See [transaction model](../concepts/transaction-model.md#renewal-and-double-counting).

**Rule version on renewal.** A renewed term keeps its rule snapshot. When its template has a newer version, the term's
menu offers **Update rules to vN…**, which shows the figures under both versions before changing anything.

## 3. Early withdrawal and termination

Fructus **simulates** early withdrawal, and records a partial withdrawal once it has happened (**Take money out**, see
[money in and out](term-deposits.md#money-in-and-out-of-a-term)). **What if I break this term…** (on a running term)
takes a date and shows, from the term's rules, what taking out the whole term would mean. A partial withdrawal is
tried in the term's money in and out (a *Money out* row, then **Discard**), and the **Need money?** planner simulates
partial withdrawals across terms. Each simulation shows:

- whether the contract allows the withdrawal, and why not;
- the interest if held to maturity, the interest earned so far, and the interest the withdrawal pays;
- the interest reduction against maturity and the interest forfeited against what was earned;
- each charge, with how it was worked out;
- the cost against holding to maturity, the cost against what was earned, and the cash the withdrawal would bring,
  with the date it would arrive after any notice.

```mermaid
flowchart TD
  A[Simulate a withdrawal: date x, amount W] --> B{x before maturity?}
  B -->|No| M[At maturity: full expected interest, no charges]
  B -->|Yes| C{Contract allows early withdrawal?}
  C -->|not-allowed, or minimum holding period not passed| R[Refused: figures shown as if the bank agreed]
  C -->|Yes| D{W less than the principal?}
  D -->|Yes| E{Partial withdrawals allowed, and W meets minimum, remaining and increment?}
  E -->|No| R
  E -->|Yes| F[Rule's early-withdrawal interest on W]
  D -->|No| F
  F --> G{Interest below 0?}
  G -->|Yes: penalty exceeds interest| H[Interest 0, the excess becomes a charge on principal]
  G -->|No| I[Tax withheld from the interest]
  H --> J[Add contract charges: fixed, percentage, break cost]
  I --> J
  J --> K[Proceeds = W + interest - charges, available after notice]
```

| Scenario | Support | Effect |
|---|---|---|
| Full early termination, without interest penalty | Simulated | Rule `fraction` with `pct: 100`: the withdrawal keeps all accrued interest. |
| Full early termination, with reduced interest | Simulated | Rules `demand`, `fraction`, `ratePenalty`, `tiered`: the interest paid is recalculated; the difference is interest forfeited. |
| Interest forfeiture | Simulated | Rule `none`: no interest is paid; all accrued interest is forfeited. |
| Explicit fees or penalties | Simulated | `penalties`: a fixed fee, a percentage of the amount withdrawn, or a break cost, each reported apart from interest. A `penaltyMonths` rule can exceed the interest earned and cut into principal. |
| A deposit that does not permit early withdrawal | Simulated | `access.early: not-allowed`: the simulation is refused, and shows what the rule would pay if the bank agreed. The term counts as *locked* in liquidity. |
| Partial withdrawal | Simulated | Allowed only when the rule has `access.partial`; the rest stays in the deposit on the same terms. |
| Recording an early termination | Manual | Fructus cannot record one. Record the money returned in Wealthfolio, and the interest paid as an INTEREST activity. Then either **Delete** the term or **Edit** it: setting the term length to end on the withdrawal date changes the term's maturity and therefore its expected interest. |
| Recording a partial withdrawal | Direct | **Take money out** in the term's menu records it: it takes from the original amount and each top-up in proportion, what stays in earns as before, and the part taken out is settled on its day by the early-withdrawal rule ([specification](../dsl/specification.md#515-withdrawals)). Charges are recorded in Wealthfolio with the money. |

The [specification](../dsl/specification.md#510-access-and-early-withdrawal-charges) defines every figure of the
simulation. Banks do not all apply the same early-withdrawal policy: the simulation follows the rule recorded for the
term, which may differ from the bank's actual terms.

## 4. Other scenarios

| Scenario | Support | How to represent it |
|---|---|---|
| Additional contribution to a running deposit | Direct | **Add money** in the term's menu records a [top-up](term-deposits.md#money-in-and-out-of-a-term): it earns from its own day and matures with the term. |
| Interest paid periodically | Direct | A rule with `payout` monthly, quarterly, semiannual or annual. Each payment is matched to INTEREST activities separately; a periodic payment that is more than late-after days overdue without a match is listed as missed, and can be recorded with **Record interest**. |
| Variable interest rate | Not supported | A rate change during the term cannot be represented. **Edit** changes the rate for the whole term. |
| Missed or delayed maturity payment | Direct | The term stays `waiting`, then becomes `late` after the late-after period, and is flagged above the list. It becomes `paid` when a matching activity appears. |
| Incorrect deposit details | Direct | **Edit** the term. All figures are recalculated from the corrected details. Editing keeps the rule snapshot unless the template is changed. Interest already recorded in Wealthfolio is not changed. |
| Cancellation before the start date | Direct | **Delete** the `upcoming` term. |
