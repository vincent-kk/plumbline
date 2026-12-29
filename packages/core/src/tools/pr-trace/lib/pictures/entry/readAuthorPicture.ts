import type { CacheStore } from '#core/tools/cache-store';
import { readPicture } from '#core/tools/github';
import { ENTRY_NAMESPACE } from '#core/tools/pr-trace/constants/entryFormat';
import {
  PICTURE_FORMAT_VERSION,
  PICTURE_LAYOUT,
} from '#core/tools/pr-trace/constants/pictureFormat';
import type {
  Author,
  AuthorPicture,
} from '#core/tools/pr-trace/types/authorPicture';
import { isNoneFresh } from '../../records/isNoneFresh';
import { pictureKey } from './pictureKey';

/**
 * Reads what is stored of an author's picture. An address holds for good, and that there is none for as long as "no pull
 * request" does. A cut address would be that of somebody else, so its length has to fit, and it is judged as one that GitHub gave.
 * @param now - The time in Unix seconds.
 * @returns It, or `undefined` for a miss, an entry of another form and one that is too old.
 */
export async function readAuthorPicture(
  store: CacheStore,
  author: Author,
  now: number,
): Promise<AuthorPicture | undefined> {
  const value = await store.get(ENTRY_NAMESPACE, pictureKey(author));
  const { headerBytes, magic } = PICTURE_LAYOUT;
  const bytes = Buffer.from(value ?? []);
  if (
    bytes.length < headerBytes ||
    !bytes.subarray(0, magic.length).equals(magic) ||
    bytes.readUInt16LE(4) !== PICTURE_FORMAT_VERSION
  ) {
    return undefined;
  }
  const askedAt = bytes.readUInt32LE(6);
  const length = bytes.readUInt16LE(10);
  if (bytes.length !== headerBytes + length) {
    return undefined;
  }
  if (length === 0) {
    return isNoneFresh(askedAt, now) ? { askedAt } : undefined;
  }
  const address = bytes.toString('utf8', headerBytes);
  const picture = readPicture(address, author.host);
  return picture === address ? { picture, askedAt } : undefined;
}
