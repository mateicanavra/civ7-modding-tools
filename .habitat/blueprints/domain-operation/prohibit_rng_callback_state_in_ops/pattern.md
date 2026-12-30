---
level: error
---
# Prohibit RNG Callback State In Ops

Domain-module operations must not accept ambient RNG callbacks or use RNG state through
options/context.

```grit
language js(typescript)

$node where {
  or {
    $node <: includes "RngFunction",
    $node <: includes "options.rng",
    $node <: includes "ctx.rng"
  },
  $node <: or {
    contains "RngFunction",
    contains "options.rng",
    contains r"\bctx\.rng\b"
  },
  $filename <: r".*packages/[^/]+/src/domain/[^/]+/modules/[^/]+/ops/.+\.ts$"
}
```
