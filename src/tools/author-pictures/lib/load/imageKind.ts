/** How the files of the kinds that are drawn begin, in hexadecimal digits. */
const BEGINNINGS = [
  ['png', /^89504e470d0a1a0a/],
  ['jpeg', /^ffd8ff/],
  ['gif', /^47494638(?:37|39)61/],
  ['webp', /^52494646.{8}57454250/],
] as const;

/**
 * Tells the kind of an image by its first bytes, whatever its server says of it.
 * @returns The kind as a media type names it, or `undefined` for anything else, such as a drawing, which can hold more
 *   than an image.
 */
export function imageKind(
  bytes: Buffer,
): (typeof BEGINNINGS)[number][0] | undefined {
  const beginning = bytes.toString('hex', 0, 12);
  return BEGINNINGS.find(([, form]) => form.test(beginning))?.[0];
}
