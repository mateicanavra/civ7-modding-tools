/** Check relative file names and prefix conflicts without consulting a host filesystem. */
export function indexModPaths(paths: readonly string[]): ReadonlySet<string> {
  const files = new Set<string>();
  for (const path of paths) {
    if (
      typeof path !== "string" ||
      /^[a-z]:/i.test(path) ||
      path.includes("\\") ||
      path.includes("\0") ||
      path.split("/").some((part) => !part || part === "." || part === "..")
    ) {
      throw new Error(`Invalid relative mod file path: ${path}`);
    }
    if (files.has(path)) throw new Error(`Duplicate mod file path: ${path}`);
    files.add(path);
  }
  for (const path of files) {
    for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) {
      if (files.has(path.slice(0, i))) throw new Error(`File used as a directory: ${path}`);
    }
  }
  return files;
}
