import * as crypto from 'node:crypto';
import type { KillValues } from './killConfig';

/** The value a kill-test writer stores under `key`; its length and bytes follow from the key. */
export function killValue(
  key: string,
  { small, large, largeShare = 0 }: KillValues,
): Buffer {
  const hash = crypto.createHash('sha256').update(key).digest();
  const [min, max] =
    large !== undefined && hash.readUInt16LE(4) / 65536 < largeShare
      ? large
      : small;
  return Buffer.alloc(min + (hash.readUInt32LE(0) % (max - min + 1)), hash);
}
