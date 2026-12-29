import type { CacheStore } from '#core/tools/cache-store';
import { BLAME_NAMESPACE } from '#core/tools/blame-engine/constants/blameFormat';
import type { FileBlame } from '#core/tools/blame-engine/types/fileBlame';
import { decodeEntry } from '../../entry/decodeEntry';

/**
 * Reads a shared entry.
 * @param store - The shared cache store.
 * @param key - The serialized blame key.
 * @returns The stored table, or `undefined` when there is none or it cannot be decoded.
 */
export async function readStored(
  store: CacheStore,
  key: Uint8Array,
): Promise<FileBlame | undefined> {
  const entry = await store.get(BLAME_NAMESPACE, key);
  return entry === undefined ? undefined : decodeEntry(entry);
}
