import * as fs from 'node:fs';
import type { ProcessEnd } from './classifyExit';

const MISSING = 'ENOENT';
const NO_FOLDER = 'ENOTDIR';

/**
 * Tells what kept git from starting. The systems say `ENOENT` for a missing git and for a missing working folder alike, and Windows
 * also for a file in the place of that folder.
 * @param code - The system error code of the start; nothing when it began.
 * @param cwd - The working folder it was to start in.
 */
export function startFailure(
  code: string | undefined,
  cwd: string,
): Pick<ProcessEnd, 'spawnErrorCode' | 'cwdMissing'> {
  if (code !== MISSING) {
    return { spawnErrorCode: code, cwdMissing: false };
  }
  try {
    return fs.statSync(cwd).isDirectory()
      ? { spawnErrorCode: code, cwdMissing: false }
      : { spawnErrorCode: NO_FOLDER, cwdMissing: false };
  } catch {
    return { spawnErrorCode: code, cwdMissing: true };
  }
}
