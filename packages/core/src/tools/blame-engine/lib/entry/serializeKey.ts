import type { BlameKey } from '#core/tools/key-memory';
import { ENTRY_FORMAT_VERSION } from '../../constants/blameFormat';

/** The first field of every blame cache key. */
const KEY_MARK = 'plumbline-blame';

/**
 * Turns key material into cache key bytes (card `bl-6`): UTF-8 fields separated by
 * NUL, the format version first, so a reader of one version never forms another
 * version's key, and the path bytes last, as they may hold any byte but NUL.
 */
export function serializeKey(key: BlameKey): Uint8Array {
  const text = [
    KEY_MARK,
    String(ENTRY_FORMAT_VERSION),
    key.commit,
    key.options,
    key.shallowHash,
    key.graftsHash,
    key.gitVersion,
    '',
  ].join('\0');
  return Uint8Array.from(
    Buffer.concat([Buffer.from(text), Buffer.from(key.path)]),
  );
}
