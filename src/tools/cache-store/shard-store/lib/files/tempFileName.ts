import * as crypto from 'node:crypto';
import { TEMP_FILE_PREFIX } from '../../constants/fileNames';
import type { HostIdentity } from './readHostIdentity';

/** A new temporary file name: `.tmp-<host>-<boot>-<pid>-<random>`. */
export function tempFileName(
  { host, boot }: HostIdentity,
  pid: number,
): string {
  return `${TEMP_FILE_PREFIX}${host}-${boot}-${pid}-${crypto.randomBytes(4).toString('hex')}`;
}
