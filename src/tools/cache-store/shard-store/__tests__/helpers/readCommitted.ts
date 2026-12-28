import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Reads the writers' journals in `journals`: each complete line names a record whose
 * write returned, and the shard it went to when the writer appended directly.
 */
export function readCommitted(
  journals: string,
): Array<{ key: string; shard: number | undefined }> {
  return fs
    .readdirSync(journals)
    .filter((name) => name.startsWith('journal-'))
    .flatMap((name) => {
      const lines = fs
        .readFileSync(path.join(journals, name), 'utf8')
        .split('\n');
      return lines.slice(0, -1).map((line) => {
        const [key = '', shard] = line.split(' ');
        return { key, shard: shard === undefined ? undefined : Number(shard) };
      });
    });
}
