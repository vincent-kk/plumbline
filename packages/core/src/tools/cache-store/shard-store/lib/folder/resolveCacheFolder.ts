import {
  pathOf,
  userCacheFolder,
  type CacheFolderHost,
} from '#core/tools/platform';

/** The store folder under the user cache folder. */
const STORE_PARTS = ['plumbline', 'shards'] as const;

/**
 * The store folder in the operating system's user cache folder (card `cs-9`).
 * @returns Nothing without a home.
 */
export function resolveCacheFolder(host: CacheFolderHost): string | undefined {
  const folder = userCacheFolder(host);
  return folder && pathOf(host.kind).join(folder, ...STORE_PARTS);
}
