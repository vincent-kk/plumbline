/** The byte order mark VS Code's `utf8bom` encoding writes. */
const BOM = Uint8Array.from([0xef, 0xbb, 0xbf]);

/**
 * The bytes a document's text is saved as, for blaming unsaved text (card `bl-11`).
 * @param encoding - The document's `encoding`, such as `utf8` or `utf8bom`.
 * @returns The bytes, or `undefined` for an encoding other than UTF-8, whose text is
 *   not blamed until it is saved.
 */
export function contentBytes(
  text: string,
  encoding: string,
): Uint8Array | undefined {
  const utf8 = Uint8Array.from(Buffer.from(text, 'utf8'));
  if (encoding === 'utf8') {
    return utf8;
  }
  return encoding === 'utf8bom'
    ? Uint8Array.from([...BOM, ...utf8])
    : undefined;
}
