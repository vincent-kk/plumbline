import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { IGNORE_REVS_FILE } from '../../constants/blameFormat';

/**
 * Hashes the worktree's ignore file (card `bl-9`).
 * @param root - The worktree's top folder.
 * @returns The lowercase hexadecimal SHA-256 of its bytes, or `undefined` when it
 *   cannot be read, as when it does not exist or is a folder.
 */
export function hashIgnoreRevsFile(root: string): string | undefined {
  try {
    const bytes = fs.readFileSync(path.join(root, IGNORE_REVS_FILE));
    return crypto.createHash('sha256').update(bytes).digest('hex');
  } catch {
    return undefined;
  }
}
