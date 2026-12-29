/** The byte each one-letter escape of git's C-style quoting stands for. */
const ESCAPES: Readonly<Record<string, number>> = {
  a: 0x07,
  b: 0x08,
  t: 0x09,
  n: 0x0a,
  v: 0x0b,
  f: 0x0c,
  r: 0x0d,
  '"': 0x22,
  '\\': 0x5c,
};

/**
 * Reads a path as git prints it: as is, or inside double quotes with C escapes and
 * three-digit octal bytes when it holds special or non-ASCII bytes.
 * @returns The path bytes, or `undefined` for a quoted path with a broken escape.
 */
export function unquoteCPath(text: Uint8Array): Uint8Array | undefined {
  const raw = Buffer.from(text);
  if (raw[0] !== 0x22) {
    return Uint8Array.from(raw);
  }
  if (raw.length < 2 || raw[raw.length - 1] !== 0x22) {
    return undefined;
  }
  const out: number[] = [];
  for (let i = 1; i < raw.length - 1; i++) {
    if (raw[i] !== 0x5c) {
      out.push(raw[i]!);
      continue;
    }
    const octal = raw.subarray(i + 1, i + 4).toString();
    const letter = ESCAPES[String.fromCharCode(raw[i + 1] ?? 0)];
    if (/^[0-3][0-7]{2}$/.test(octal)) {
      out.push(parseInt(octal, 8));
      i += 3;
    } else if (letter !== undefined) {
      out.push(letter);
      i += 1;
    } else {
      return undefined;
    }
  }
  return Uint8Array.from(out);
}
