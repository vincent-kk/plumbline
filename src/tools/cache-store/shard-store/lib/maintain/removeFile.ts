import * as fs from 'node:fs';

/**
 * Deletes one store file; the only place files are deleted. Called from maintenance
 * and deferred tasks, never from `get` or `put` (card `cs-6`).
 * @returns Whether the file is gone now, whoever deleted it.
 */
export function removeFile(file: string): boolean {
  try {
    fs.unlinkSync(file);
    return true;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT';
  }
}
