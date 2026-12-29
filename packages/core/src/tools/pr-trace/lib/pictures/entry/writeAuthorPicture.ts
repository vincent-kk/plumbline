import type { CacheStore } from '#core/tools/cache-store';
import { ENTRY_NAMESPACE } from '#core/tools/pr-trace/constants/entryFormat';
import {
  PICTURE_FORMAT_VERSION,
  PICTURE_LAYOUT,
} from '#core/tools/pr-trace/constants/pictureFormat';
import type {
  Author,
  AuthorPicture,
} from '#core/tools/pr-trace/types/authorPicture';
import { pictureKey } from './pictureKey';

/**
 * Stores the address of an author's picture, or that GitHub had none.
 * @throws RangeError (as a rejection) when the time or the length does not fit the entry.
 */
export async function writeAuthorPicture(
  store: CacheStore,
  author: Author,
  { askedAt, picture = '' }: AuthorPicture,
): Promise<void> {
  const { headerBytes, magic } = PICTURE_LAYOUT;
  const header = Buffer.alloc(headerBytes);
  magic.copy(header, 0);
  header.writeUInt16LE(PICTURE_FORMAT_VERSION, 4);
  header.writeUInt32LE(Math.floor(askedAt), 6);
  const address = Buffer.from(picture);
  header.writeUInt16LE(address.length, 10);
  const value = Buffer.concat([header, address]);
  await store.put(ENTRY_NAMESPACE, pictureKey(author), Uint8Array.from(value));
}
