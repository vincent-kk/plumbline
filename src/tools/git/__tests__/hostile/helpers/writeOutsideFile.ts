import * as fs from 'node:fs';
import * as path from 'node:path';
import type { EventSubject } from './hostileEvents';

/**
 * Writes a file outside every repository, for a caller-supplied `--ignore-revs-file`.
 *
 * @param subject - The event subject whose temporary folder receives the file.
 * @param content - File content.
 * @returns The absolute path.
 */
export function writeOutsideFile(
  subject: EventSubject,
  content: string,
): string {
  const file = path.join(subject.repository.sibling('outside'), 'ignore-revs');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}
