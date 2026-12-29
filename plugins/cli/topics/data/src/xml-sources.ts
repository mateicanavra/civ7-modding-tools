import { promises as fs } from "node:fs";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import type { DescribeSource, XmlSource } from "@civ7/xml-graph";

async function xmlFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  async function visit(dir: string) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (entry.isFile() && /\.xml$/i.test(entry.name)) files.push(file);
    }
  }
  const stat = await fs.stat(root);
  if (stat.isFile() && /\.xml$/i.test(root)) return [root];
  if (!stat.isDirectory()) throw new Error(`Expected an XML file or directory: ${root}`);
  await visit(root);
  return files.sort((a, b) => a.localeCompare(b, "en"));
}

// Sort filenames globally before streaming. A later file can replace or delete an earlier row.
export async function* readXmlSources(root: string): AsyncGenerator<XmlSource> {
  for (const file of await xmlFiles(root)) {
    yield { file, text: await fs.readFile(file, "utf8") };
  }
}

export function localSourceLinks(cwd: string): DescribeSource {
  return (file) => ({
    label: path.relative(cwd, file),
    url: pathToFileURL(file).href,
  });
}
