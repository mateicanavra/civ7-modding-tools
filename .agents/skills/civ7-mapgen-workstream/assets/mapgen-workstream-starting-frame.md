# Trace a MapGen change

For a stage split, fill in one existing producer and the step that reads
its output. Use the same map, setup and seeds on both sides of the change.

- Recipe, configuration, setup and revision: `…`
- Before and after stage and step IDs: `…`
- Field, units, producer and iteration: `…`
- First consumer and the value it should still receive: `…`
- Observable consequence at a named hex: `…`
- Comparison that would reveal a changed value or missing effect: `…`

For example, a rainfall layer can keep its values while a later step
starts reading an earlier water budget. Compare the consumer’s actual
input as well as the image. If behavior should change, use the
[expectation ledger](earthlike-expectation-ledger.md) before tuning.
