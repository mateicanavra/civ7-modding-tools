# Applications and installed artifacts

Change an app to select a runtime, connect dependencies, start a process
or produce files for a host. If you are changing what the user can ask
for, find the [plugin](../plugins/AGENTS.md). If you're changing when
that request should be accepted, find the [service](../services/AGENTS.md).

- **Studio starts on the wrong host.** [Studio's project](mapgen-studio/project.json)
  builds the editor and launches [the daemon](civ7-daemon/server.ts).
  Its [composition](civ7-daemon/src/runtime/composition.ts) supplies the
  installation, actor and shared Operations instance. Compare
  [local and standalone Studio](mapgen-studio/README.md#where-the-editor-is-served).
  Do not add a second server to the editor.
- **A map is missing from an add-on.** [Inspect the installed pack](../docs/system/mods/map-releases.md#check-a-pack-without-redeploying)
  before rebuilding. Check [release selection](map-releases/AGENTS.md)
  before editing the recipe. Test a selection change without installing
  via `nx run map-releases:build-pack`. The [Controller build](civ7-controller-mod/AGENTS.md)
  includes the temporary Studio slot, not the named releases.
- **A CLI topic is missing.** Check [the shell](cli/AGENTS.md) for
  registration and [the topic](../plugins/AGENTS.md) for its commands.
  Verify the built launcher, not just a direct import.
- **A reader is empty.** [Atlas](civ7-atlas/README.md) builds a reader
  without books. [The modding reference](docs/TESTING.md) has MDX under
  `apps/docs` and its Nx project under `apps/docs-authoring`.
  Neither owns [the Markdown manual](../docs/AGENTS.md).

Check the owning application with `nx run <project>:check`. For Studio,
also [exercise the host you changed](../docs/system/studio/verification.md).
Use the [root workflow](../AGENTS.md) for changes spanning projects.
