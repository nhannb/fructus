# Fructus Playground

A page for trying `@fructus/engine`: pick a built-in rule or paste a rule pack, enter a deposit, and see expected and
accrued interest, the early-withdrawal figure, every payment with its exact and rounded interest, and the assumptions.
Edit the rule with the form or as JSON, side by side: a change in one shows in the other. JSON that doesn't validate
shows its errors (with the path) and the figures stay on the last valid rule. The rule's own worked examples are
recalculated as you go, and the ones that no longer match are listed. Copy the JSON, or download it as a rule pack
ready to contribute. Compare with any other rule.

It has no calculation code of its own: everything shown comes from `calculate()`. Nothing is saved or sent anywhere.

```bash
npm run playground   # from the repository root, http://localhost:5175
```
