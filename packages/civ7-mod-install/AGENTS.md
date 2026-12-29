# Mod installation plan

Compare supplied file evidence, not local directories. The caller owns
the source snapshot, staged copy, directory replacement and recovery.
Never discover Mods or a game installation here. See
[Mod replacement](../../docs/system/cli/OPERATIONS.md#mod-replacement).

Check the built package contract, evidence comparison and the shared
installer with `bunx nx run-many -t build,check,test -p civ7-mod-install,plugin-mods`.
