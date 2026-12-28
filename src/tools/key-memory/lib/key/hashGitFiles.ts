import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import type { GitFilePaths } from './readGitFilePaths';

/** The hashes of the files that move shallow and graft boundaries. */
export interface GitFileHashes {
  readonly shallowHash: string;
  readonly graftsHash: string;
}

/** Hexadecimal SHA-256 of a file's bytes, or empty when it does not exist. */
const hashFile = (file: string) => {
  try {
    return crypto
      .createHash('sha256')
      .update(fs.readFileSync(file))
      .digest('hex');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return '';
    }
    throw error;
  }
};

/**
 * Hashes the `shallow` and `info/grafts` files as they are now (card `km-1`: read for
 * every key, so a stopped watch cannot leave an old boundary in a shared key).
 * @throws The read error of a file that exists but cannot be read, such as `EISDIR`.
 */
export function hashGitFiles(paths: GitFilePaths): GitFileHashes {
  return {
    shallowHash: hashFile(paths.shallow),
    graftsHash: hashFile(paths.grafts),
  };
}
