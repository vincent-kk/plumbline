/** The extension that tells a shard file from its index file. */
export const SHARD_FILE_KIND = {
  shard: 'shard',
  index: 'index',
} as const;

/** Which of a shard's two files a name belongs to. */
export type ShardFileKind =
  (typeof SHARD_FILE_KIND)[keyof typeof SHARD_FILE_KIND];

/** How every temporary file name starts; listing and parsing tell these files by it. */
export const TEMP_FILE_PREFIX = '.tmp-';

/** The rights of the store's folder: it is for the user alone. */
export const FOLDER_MODE = 0o700;
