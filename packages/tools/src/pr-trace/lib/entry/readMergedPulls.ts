import type { MergedPull } from '../../types/knownPull';
import { textAt } from './textAt';

/**
 * Reads the pull requests of an entry, from a place to its end.
 * @throws RangeError when the bytes end inside of one.
 */
export function readMergedPulls(
  bytes: Buffer,
  start: number,
): readonly MergedPull[] {
  const pulls: MergedPull[] = [];
  let at = start;
  while (at < bytes.length) {
    const number = bytes.readUInt32LE(at);
    const mergedAt = bytes.readUInt32LE(at + 4);
    const name = textAt(bytes, at + 8);
    const [owner = '', repo = ''] = name.text.split('/');
    const title = textAt(bytes, name.end);
    const pull = { number, mergedAt, repository: { owner, repo } };
    pulls.push(title.text === '' ? pull : { ...pull, title: title.text });
    at = title.end;
  }
  return pulls;
}
