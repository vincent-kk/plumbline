import { createHash } from 'node:crypto';
import {
  PICTURE_FORMAT_VERSION,
  PICTURE_KEY_MARK,
} from '#core/tools/pr-trace/constants/pictureFormat';
import type { Author } from '#core/tools/pr-trace/types/authorPicture';

/** Builds the cache key of the picture of an author. The mail address is in it as a hash alone, together with the host. */
export function pictureKey({ email, host }: Author): Uint8Array {
  const author = createHash('sha256')
    .update(`${host.host.toLowerCase()}\0${email}`)
    .digest('hex');
  const fields = [PICTURE_KEY_MARK, String(PICTURE_FORMAT_VERSION), author];
  return Uint8Array.from(Buffer.from(fields.join('\0')));
}
