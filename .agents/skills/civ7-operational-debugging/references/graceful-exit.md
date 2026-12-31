# Restart or quit Civ VII

Check the [game operating contract](../../../../docs/system/cli/OPERATIONS.md#game-commands)
before any lifecycle action. A state disappearing on return to the main
menu can be normal. First check the [current target](firetuner-runtime.md).
Neither a lost Tuner connection nor a missing turn proves the process hung.

- To inspect an install, compare the files and receipt first. Restart
  can change both seeds and generate a new world. Preserve any evidence
  needed from the original game before leaving it. See the
  [Restart comparison](../../../../docs/projects/civ7-capability-realization/workspace-qualification.md#same-map-different-starts).
- For a required full exit, confirm authority to quit and resolve unsaved
  progress with the operator. Have one operator record the host and game
  process identity, use Civ's **Quit** control and confirm once.
- Verify independently on that host that the original process exited.
  Check for a replacement process before treating the game as stopped.
  A return to the menu leaves the application running.

If the UI is unavailable or exit is uncertain, report the last known
process and UI state. Do not repeat the request, bypass confirmation,
force termination or change live settings. After an authorized relaunch,
establish a fresh target.
