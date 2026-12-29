import { createHash } from 'node:crypto';

/** The hash of each object format, by the length of its ids. */
const HASHES: ReadonlyMap<number, string> = new Map([
  [40, 'sha1'],
  [64, 'sha256'],
]);

/**
 * Computes the id git gives these bytes as the content of a file, without a filter.
 * @param idLength - The length of the repository's ids, which tells its object format.
 * @returns The id; `undefined` for a length no format has.
 */
export function blobId(
  bytes: Uint8Array,
  idLength: number,
): string | undefined {
  const hash = HASHES.get(idLength);
  return hash === undefined
    ? undefined
    : createHash(hash)
        .update(`blob ${bytes.length}\0`)
        .update(bytes)
        .digest('hex');
}
