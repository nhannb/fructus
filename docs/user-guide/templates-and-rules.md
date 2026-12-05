# Templates and interest rules

This page explains how to choose, create, import and export the templates that give terms their interest rules. A
template is the add-on's view of a [product preset](../concepts/terminology.md#rules-and-templates). The
[rule language](../dsl/index.md) defines what a rule can express.

## Where templates are

Settings → **Templates** lists:

- **Your templates**: templates you created, duplicated or imported. They can be edited and deleted.
- **Built-in templates**: 20 templates from the built-in rule packs, for 12 countries and two generic ones. They
  cannot be edited. **Add** puts one in your list; **Added** takes it out again (not while a term uses it).

Search by country, product name, local name or common abbreviations ("FD", "CD", "tiết kiệm"). The list that **Add
term** offers is your templates, the generic templates, and the built-ins you added.

On the first visit, the list starts with the country that matches Wealthfolio's base currency. For the euro, Germany
is a guess, because several countries use the euro.

## Built-in templates are starting points

Every built-in country template has status `community`: it was written from public descriptions of a typical product,
not checked against one bank's terms, and cites no source. Rates are not part of a template; each term has its own
rate. Before relying on a built-in template, compare it with your contract: the day count, the payout, the tax
withheld and, above all, the early-withdrawal rule. All built-in templates round each payment to whole currency
units.

## Create your own template

1. In Settings → Templates, choose **New template**, or open a template's details and choose **Duplicate to edit**.
2. Set **Name**, the rule fields (compounding, day count, interest paid, *Each payment rounded to*, tax withheld,
   breaking early, access and charges), **Usual terms (months)**, **Insured per bank** with **In currency**, and
   **Note**.
3. Choose **Save**, then **Save** in Settings.

Expected result: the template appears under *Your templates* and in **Add term**.

## Edit your own template

Editing a template never changes a term that already uses it. When you change a template's rules, its version rises
by one; each term on it keeps the rules it was made with and offers **Update rules to vN…** in its menu. See
[compatibility](../dsl/compatibility.md).

## Import a rule pack

A rule pack is a JSON file of rules and presets, for example a contributor's country file or another user's export.

1. In Settings → Templates, choose **Import**, paste the pack's JSON text into *Import a rule pack*, and choose
   **Check**.
2. Review the list. The add-on shows each preset with its rules, its status and sources, whether its rules are the
   same as a template you already have, and whether its worked examples match the engine.
3. Select the presets to add and confirm, then **Save** in Settings.

Expected result: each selected preset becomes one of your templates. A pack with any error is refused with the list
of errors, and nothing is added. Nothing in a pack is executed. See [validation](../dsl/validation.md).

## Export your templates

Choose **Export yours**. The add-on saves `fructus-rules.json`, a valid rule pack with one rule and one preset per
template you own, which can be imported elsewhere or contributed to the project (see the
[contributing guide](../../CONTRIBUTING.md#contributing-an-interest-rule)).
