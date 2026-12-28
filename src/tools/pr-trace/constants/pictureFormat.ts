/** The first field of the key of an author's picture. */
export const PICTURE_KEY_MARK = 'plumbline-picture';

/** The version of the entry of an author's picture; it is part of the key and of the value. */
export const PICTURE_FORMAT_VERSION = 1;

/** The fixed part of that entry, which this module's `DETAIL.md` describes. */
export const PICTURE_LAYOUT = {
  magic: Buffer.from('PLPA'),
  headerBytes: 12,
} as const;
