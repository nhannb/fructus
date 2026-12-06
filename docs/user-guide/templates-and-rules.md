# Templates and interest rules

This page explains how to choose, create, import and export the templates that give terms their interest rules. A
template is a [rule](../concepts/terminology.md#rules-and-templates) as you choose it for a term. The
[rule language](../dsl/index.md) defines what a rule can express.

## Where templates are

Settings → **Templates** lists:

- **Your templates**: templates you created, duplicated or imported. They can be edited and deleted.
- **Built-in templates**: the newest version of each built-in rule: two generic templates and 18 products (typical
  deposits in Vietnam, Japan, South Korea, China, Taiwan, Hong Kong, Singapore, the United States, the United Kingdom,
  Germany, Australia and India). They cannot be edited. **Add** puts one in your list; **Added** takes it out again
  (not while a term uses it). Generic templates are always in the list.

Search by product name, local name, or common abbreviations ("FD", "CD", "tiết
kiệm"); the filter shows all templates, those in your list, or the generic ones. The list that **Add term** offers is
your templates, the generic templates, and the built-ins in your list.

At first, every built-in template is in your list. Take out the ones you don't use to keep **Add term** short.

## Built-in templates are starting points

Every built-in product template has status `community`: it was written from public descriptions of a typical product,
not checked against one bank's terms, and cites no source. Rates are not part of a template; each term has its own
rate. Before relying on a built-in template, compare it with your contract: the day count, the payout, the tax
withheld and, above all, the early-withdrawal rule. All built-in templates round each payment to whole currency
units.

## Create your own template

1. In Settings → Templates, choose **New template**, or open a template's details and choose **Duplicate to edit**.
2. Set **Name**, the rule fields (compounding, day count, interest paid, *Each payment rounded to*, tax withheld,
   breaking early, access and charges), **Usual terms (months)** and **Note**. Deposit-insurance limits are set
   per currency in Settings → General, not on a template.
3. Choose **Save**, then **Save** in Settings.

Expected result: the template appears under *Your templates* and in **Add term**.

## Edit your own template

Editing a template never changes a term that already uses it. When you change a template's rules, its version rises
by one; each term on it keeps the rules it was made with and offers **Update rules to vN…** in its menu. See
[compatibility](../dsl/compatibility.md).

## Import a rule pack

A rule pack is a JSON file of rules, for example a contributor's file or another user's export.

1. In Settings → Templates, choose **Import**, paste the pack's JSON text into *Import a rule pack*, and choose
   **Check**.
2. Review the list. The add-on shows each rule (the newest version, when the pack holds several) with what it does,
   its status and sources, whether its rules are the same as a template you already have, and whether its worked
   examples match the engine.
3. Select the rules to add and confirm, then **Save** in Settings.

Expected result: each selected rule becomes one of your templates. A pack with any error is refused with the list
of errors, and nothing is added. Nothing in a pack is executed. See [validation](../dsl/validation.md).

## Export your templates

Choose **Export yours**. The add-on saves `fructus-rules.json`, a valid rule pack with one rule per template you own,
product details included, which can be imported elsewhere or contributed to the project (see the
[contributing guide](../../CONTRIBUTING.md#contributing-an-interest-rule)).
