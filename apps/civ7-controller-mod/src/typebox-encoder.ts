/** The UTF-8 operation used by TypeBox hashing in App UI, which lacks a host TextEncoder. */
export class TextEncoder {
  encode(input = ""): Uint8Array {
    const bytes: number[] = [];
    for (const character of input) {
      // String iteration pairs valid surrogates. Replace any remaining lone surrogate.
      let point = character.codePointAt(0)!;
      if (point >= 0xd800 && point <= 0xdfff) point = 0xfffd;
      if (point <= 0x7f) {
        bytes.push(point);
      } else if (point <= 0x7ff) {
        bytes.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f));
      } else if (point <= 0xffff) {
        bytes.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f));
      } else {
        bytes.push(
          0xf0 | (point >> 18),
          0x80 | ((point >> 12) & 0x3f),
          0x80 | ((point >> 6) & 0x3f),
          0x80 | (point & 0x3f)
        );
      }
    }
    return new Uint8Array(bytes);
  }
}
