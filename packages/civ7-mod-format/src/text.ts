import { escapeUTF8 } from "entities/escape";

export const declaration = '<?xml version="1.0" encoding="utf-8"?>';

/** Values are literal text, including any entity-looking substrings. */
export function escapeXml(value: string): string {
  for (const char of value) {
    const n = char.codePointAt(0)!;
    if (
      (n < 32 && n !== 9 && n !== 10 && n !== 13) ||
      (n >= 0xd800 && n <= 0xdfff) ||
      n === 0xfffe ||
      n === 0xffff
    ) {
      throw new Error("Invalid XML 1.0 character.");
    }
  }
  return escapeUTF8(value).replaceAll("\r", "&#13;");
}

export function attribute(value: string): string {
  return escapeXml(value).replaceAll("\t", "&#9;").replaceAll("\n", "&#10;");
}

export function renderEnglishText(
  rows: readonly { readonly tag: string; readonly text: string }[]
): string {
  const tags = new Set<string>();
  const lines = [declaration, "<Database>", "\t<EnglishText>"];
  for (const { tag, text } of rows) {
    if (!tag.trim() || tags.has(tag))
      throw new Error(`Missing or duplicate localization tag: ${tag}`);
    tags.add(tag);
    lines.push(
      `\t\t<Row Tag="${attribute(tag)}">`,
      `\t\t\t<Text>${escapeXml(text)}</Text>`,
      "\t\t</Row>"
    );
  }
  return [...lines, "\t</EnglishText>", "</Database>", ""].join("\n");
}
