/** The bytes of the length before a text. */
const LENGTH_BYTES = 2;

/**
 * Reads a text of an entry: its length and as many bytes as are there.
 * @returns It and the place after it, which may lie behind the end of a damaged entry.
 * @throws RangeError when not even the length is there.
 */
export function textAt(
  bytes: Buffer,
  at: number,
): { readonly text: string; readonly end: number } {
  const start = at + LENGTH_BYTES;
  const end = start + bytes.readUInt16LE(at);
  return { text: bytes.toString('utf8', start, end), end };
}
