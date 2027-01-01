import {
  type GitExecOptions,
  getSubtreeConfig,
  listSubtreeConfigs,
  prepareSubtreeAdd,
  removeSubtreeConfig,
  type SubtreeConfigEntry,
  type SubtreeLink,
  saveSubtreeConfig,
  subtreePushWithFetch,
} from "@civ7/plugin-git";

declare const invocation: GitExecOptions;
const root: string = await prepareSubtreeAdd("mods/example", { allowDirty: false }, invocation);
// @ts-expect-error Dirty-tree consent never permits replacing the destination.
await prepareSubtreeAdd("mods/example", { overwrite: true }, { cwd: root });
const entries: SubtreeConfigEntry[] = await listSubtreeConfigs("mod", invocation);
const link: SubtreeLink | undefined = await getSubtreeConfig("mod", "example", invocation);
if (link?.remoteName && link.branch && link.repoUrl) {
  await subtreePushWithFetch(
    "mods/example",
    link.remoteName,
    link.branch,
    { expectedUrl: link.repoUrl, trunk: "main" },
    invocation
  );
}
await saveSubtreeConfig(
  "mod",
  {
    slug: "example",
    repoUrl: "https://example.invalid/mod",
    remoteName: "example",
    branch: "work",
  },
  invocation
);

// @ts-expect-error A list item is not a complete link to write.
await saveSubtreeConfig("mod", entries[0], invocation);
// @ts-expect-error Removing a link cannot remove imported files.
await removeSubtreeConfig("mod", { slug: "example", deleteLocal: true });
await subtreePushWithFetch("mods/example", "example", "work", {
  expectedUrl: "https://example.invalid/mod",
  // @ts-expect-error The CLI, not Git mechanics, decides whether to update trunk.
  autoFastForwardTrunk: true,
});
