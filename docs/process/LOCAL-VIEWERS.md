# Local Study Viewers

This guide covers portable Civ7 study galleries. Actual hosting addresses,
storage roots and service state belong in a private instance runbook, not Git.
See [public content boundaries](../DOCS.md#public-content-boundary).

## Find The Evidence

- [Read a book](../../apps/civ7-atlas/README.md) in Civ VII Atlas or
  [stage a local copy](../../apps/civ7-atlas/README.md#add-a-book).
  Follow the plate caption to the study that produced it.
- [Delivery inventory](../projects/native-map-controls/delivery-inventory.md):
  milestone status, dated build identities and relative gallery artifact names.
- [Visual audit](../projects/native-map-controls/visual-audit.md): native camera
  receipts, whole-map views and interpretation limits.
- [Network coherence](../projects/native-map-controls/network-coherence-investigation.md):
  retained physical flow arrows, discharge and same-seed comparisons.
- [Thermal discriminator](../projects/native-map-controls/thermal-boundary-discriminator.md):
  numerical studies and their explicit scientific nonselection or admission.

Gallery names such as `earthlike-marine-ice-atlas-20261002/index.html` identify
artifacts relative to the operator's selected atlas root; they are not public
download links. Keep a private current-host index so these remain discoverable
after a worktree or execution host changes.

## Compare river density

Does a sparser river setting change the classified network while the same
water flows over the same ground? From the root of a
[prepared checkout](CONTRIBUTING.md#getting-started), run the
[comparison tool](../../packages/swooper-physics/src/tools/compare-coherence.ts)
in a fresh output directory. This generates two portable Earthlike maps.
Both use Huge with map and game seeds set to 1018. Only
`hydrology-hydrography.knobs.riverDensity` changes from the
[shipped value](../../packages/swooper-physics/src/maps/configs/swooper-earthlike.config.json)
`normal` to `sparse`.

```sh
bunx --no-install nx run swooper-physics:build
study=$(mktemp -d)
printf 'Study directory %s\n' "${study:?}"
bun packages/swooper-physics/src/tools/compare-coherence.ts \
  --output "$study" --size huge --seed 1018 --variants baseline,sparse-rivers
```

1. Wait for the command to finish successfully. In `comparison.json`, match
   `requestedVariants` against the IDs in `variants`. Require both `baseline`
   and `sparse-rivers`, each with `status` of `complete` and `verification.status`
   of `pass`. The tool writes after each variant, so a partial file can say
   `pass` after the baseline alone.
2. In the sparse record, `baselineComparison.heldFieldsMatch` should be
   `true`. This confirms matching hashes for `elevation`, `flowDir`, `lakeMask`,
   `discharge`, `waterSurface`, `landMask` and `seaLevel`. If verification
   fails, keep the report and both logs. Read `verification.reasons` before
   attributing a difference to river classification.
3. Open `index.html` in the study directory. **Class changes** counts cells
   whose river class differs. **River / exposed** shows minor and major
   sources as a share of exposed land. A passing comparison can have zero
   class changes. To check a specific hex, compare `river`, `receiver` and
   `discharge` at index `x + y * width` in `baseline.data.json` and
   `sparse-rivers.data.json`.

Report the observed counts with the size, seeds and revision. This comparison
tests one generated pair. It cannot establish what the game placed or where
units can travel. Repeat with a fresh baseline and directory for another seed.

## Retain And Publish

Keep original PNGs, mobile thumbnails, manifests, compact data, source identities
and reproduction instructions together outside Git. Temporary output and
worktree copies are not the durable evidence authority. Never silently replace
an earlier gallery's source, build, seed or receipts with a later run.

Use the [private edition record](../../.agents/skills/civ7-recipe-book/assets/edition.md)
to connect the book to its inputs and previous edition. Keep earlier gallery
paths reachable. If originals are missing, record the gap and who checked
the copies. A working viewer or a prior hash check cannot recover missing
source files.

Native photographs establish appearance. Generated physical-field views show
model intent. Neither proves unit passage, Earth calibration or engine behavior
without the corresponding data or gameplay witness.

Use a standard static server with an explicitly selected document root. Bind
the origin to loopback; publish only that origin through existing access tooling.
For private remote viewing, prefer [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve)
over a bespoke network service. Public Funnel is a different exposure decision.
Inspect existing routes first and change only the selected viewer route; do not
reset unrelated services or expose game control ports. Select local paths and
addresses in private configuration, not committed launch files.

## Verify A Milestone

Check original and thumbnail dimensions, hashes and nonblank content. Compare
served HTML, manifest and representative image bytes with retained files. Open
the viewer at desktop and phone widths and check all images load without text
overlap or horizontal overflow. Visually inspect the intended panels, not just
the first thumbnail. Record native capture, generated render and publication
checks separately so a working URL cannot be mistaken for fresh game evidence.

Label native screenshots separately from reconstructed map artwork. The
[historical camera and capture commands](../system/cli/OPERATIONS.md#legacy-game-commands)
are not available in the current CLI. For supported game operations see
the [portable operating guide](CIV-DEVELOPMENT-HOST.md).
