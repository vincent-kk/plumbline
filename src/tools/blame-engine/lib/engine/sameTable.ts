import type { FileBlame } from '../../types/fileBlame';

/** One group as comparable text. */
const groupText = (group: FileBlame['groups'][number]) =>
  [
    group.commit,
    group.origLine,
    group.finalLine,
    group.count,
    Buffer.from(group.origPath ?? []).toString('hex'),
    group.boundary ?? false,
  ].join(' ');

/** Whether two tables give every line the same commit, original line, path and boundary. */
export function sameTable(a: FileBlame, b: FileBlame): boolean {
  return (
    a.lineCount === b.lineCount &&
    a.groups.map(groupText).join('\n') === b.groups.map(groupText).join('\n')
  );
}
