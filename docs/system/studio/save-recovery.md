# Preserve a Studio map after an interrupted Save

If you own the checkout and a project map is missing or differs from what
the author saved, **pause cleanup and further saves**. A hidden directory
can hold the only copy of an edit.

Ask the author to [check the original Save](../../../apps/mapgen-studio/README.md#recover-a-save)
in the submitting tab and [export their current draft](../../../apps/mapgen-studio/README.md#keep-a-portable-copy).
The export may include later edits. Studio checks the original submission.
The CLI's `game operations current --json` shows shared activity. Even a
matching request ID there cannot confirm which revision was saved.

## Find the copies

Use the checkout that served the editor. Get the **recipe and map ID** from
the submitted map. Two recipes can use the same ID.

| Recipe | Project directory from the repository root |
| --- | --- |
| Swooper Physics (`standard`) | [`packages/swooper-physics/src/maps/configs/`](../../../packages/swooper-physics/src/maps/configs/) |
| Orison: Heartlands (`orison-heartlands`) | [`packages/orison-heartlands/src/maps/configs/`](../../../packages/orison-heartlands/src/maps/configs/) |

Wait for writers to finish. Show hidden files and look beside
`<map-id>.config.json` for **every** `.save-<map-id>-<random>/previous`.
For a map called River Trial, look for `river-trial.config.json` and all
directories starting with `.save-river-trial-`. Check even if the project
file exists. Neither a receipt nor **Open project maps** lists these copies.

## Preserve and compare

1. Inspect the project file and each `previous` entry without following
   links. If a candidate is a symlink, directory, file with multiple hard
   links or unreadable file, leave it in place. Never restore it as a map.
2. Before staging or cleanup, preserve the current project file, if present,
   and all matching directories privately outside the checkout. Copy without
   following links and preserve names, bytes and permissions. Keep the hidden
   directories out of Git. Compare only verified regular files with the
   export. Check the recipe, ID and settings with the author. The newest
   file may belong to another editor.
3. Choose how to restore the verified map.
   - **Name free.** Copy the regular file to `<map-id>.config.json` in the
     matching recipe directory. Use a copy operation that fails if another
     file appears there.
   - **Name taken.** Leave the existing file alone. To keep both versions,
     [import a private copy](../../../apps/mapgen-studio/README.md#keep-a-portable-copy)
     named `<map-id>.config.json` and [save under a new ID](../../../apps/mapgen-studio/README.md#keep-both-versions)
     when ready to deploy. Renaming the file alone leaves its internal ID unchanged.

Copying a file back leaves the installed catalog alone. Reopen the
project map and [check the installation](../../../apps/mapgen-studio/README.md#check-installation)
to compare the current files. That comparison cannot settle a missing Save reply.
