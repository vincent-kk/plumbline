/** Stands in a name for a byte that is no UTF-8, with the byte in octal after it. */
export const UNKNOWN_LETTER = '\ufffd';

/**
 * One character of UTF-8 beyond ASCII, or else one byte that is none, where each byte is a letter. The
 * letter above counts as three bytes where a name has it before such a number.
 */
const CHARACTER =
  /(?!\xef\xbf\xbd[23][0-7]{2})([\xc2-\xdf][\x80-\xbf]|\xe0[\xa0-\xbf][\x80-\xbf]|[\xe1-\xec\xee\xef][\x80-\xbf]{2}|\xed[\x80-\x9f][\x80-\xbf]|\xf0[\x90-\xbf][\x80-\xbf]{2}|[\xf1-\xf3][\x80-\xbf]{3}|\xf4[\x80-\x8f][\x80-\xbf]{2})|[\x80-\xff]/g;
/** The letter as it stands among single bytes. */
const LETTER_BYTES = Buffer.from(UNKNOWN_LETTER).toString('latin1');

const inBytes = (one: string, known?: string) =>
  known ?? LETTER_BYTES + one.charCodeAt(0).toString(8);

/**
 * Reads the names of files, so that two of them are never the same text. A name that is no UTF-8 cannot
 * be found on the disk by its text; the letter in it tells that, where the `\377` of git could as well be
 * the name of another file.
 */
export function pathText(bytes: Uint8Array): string {
  const buffer = Buffer.from(bytes);
  const text = buffer.toString('utf8');
  if (!text.includes(UNKNOWN_LETTER)) {
    return text;
  }
  const marked = buffer.toString('latin1').replace(CHARACTER, inBytes);
  return Buffer.from(marked, 'latin1').toString('utf8');
}
