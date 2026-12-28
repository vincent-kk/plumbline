import { MOST_LIST_CHARACTERS } from '../../constants/limits';
import type { Change, Withheld } from '../../types/change';
import { quotedPath } from '../names/quotedPath';

const WITHHELD: Readonly<Record<Withheld, string>> = {
  rule: 'content withheld',
  binary: 'binary',
  submodule: 'submodule',
  'no-file': 'not a file',
  large: 'not read',
  generated: 'generated',
};

const lineOf = (change: Change) => {
  const { additions, deletions, oldPath, path, status, withheld } = change;
  return [
    ...[status, ...(oldPath === undefined ? [] : [quotedPath(oldPath), '->'])],
    quotedPath(path),
    ...(additions === undefined ? [] : [`+${additions} -${deletions ?? 0}`]),
    ...(withheld === undefined ? [] : [`(${WITHHELD[withheld]})`]),
  ].join(' ');
};

/** Lists every file of the commit with what became of it, as far as there is room. */
export function listFiles(changes: readonly Change[]): string {
  const lines: string[] = [];
  let size = 0;
  for (const change of changes) {
    const line = lineOf(change);
    size += line.length + 1;
    if (size > MOST_LIST_CHARACTERS) {
      return [...lines, `… ${changes.length - lines.length} more files`].join(
        '\n',
      );
    }
    lines.push(line);
  }
  return lines.join('\n');
}
