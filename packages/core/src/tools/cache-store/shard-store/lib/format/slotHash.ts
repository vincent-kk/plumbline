import * as crypto from 'node:crypto';
import { SHARD_FORMAT } from '../../constants/shardFormat';

/**
 * The slot of an entry: the first 16 bytes of SHA-256 over the UTF-8 namespace, a NUL
 * and the key, so equal keys of two namespaces never meet.
 */
export function slotHash(namespace: string, key: Uint8Array): Buffer {
  return crypto
    .createHash('sha256')
    .update(namespace, 'utf8')
    .update(Buffer.of(0))
    .update(key)
    .digest()
    .subarray(0, SHARD_FORMAT.slotBytes);
}
