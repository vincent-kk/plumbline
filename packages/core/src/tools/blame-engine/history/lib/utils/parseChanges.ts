import type { CommitFile } from '../../types/history';

/** The letters git gives a change; the similarity after `R` is not kept. */
const STATUS: Readonly<Record<string, CommitFile['status']>> = {
  A: 'added',
  D: 'deleted',
  M: 'modified',
  R: 'renamed',
  T: 'retyped',
};

/** The start of a `--raw` entry: both modes, both ids and the letter. */
const RAW = /^\n?:(\d{6}) (\d{6}) ([0-9a-f]+) ([0-9a-f]+) ([A-Z])/;

/** The start of a `--numstat` entry; `-` stands for the lines of a binary file. */
const NUMSTAT = /^(\d+|-)\t(\d+|-)\t/;

/** Gives the text of a field as a copy: a part of a text would hold all that git wrote for as long as it is kept. */
const asUtf8 = (latin1: string) =>
  Buffer.from(latin1, 'latin1').toString('utf8');

/** A count of lines, or nothing for a binary file. */
const linesOf = (text: string | undefined) =>
  text === undefined || text === '-' ? undefined : Number(text);

/**
 * Reads the changes of `diff` or `log` with `--raw --numstat -z`: every raw entry, then every count, both by
 * path. A renamed file has its two paths in fields of their own.
 */
export function parseChanges(output: Uint8Array): readonly CommitFile[] {
  // As Latin-1, two names that are not UTF-8 stay two names.
  const fields = Buffer.from(output).toString('latin1').split('\0');
  const files: Omit<CommitFile, 'additions' | 'deletions'>[] = [];
  const counts = new Map<string, RegExpExecArray>();
  for (let at = 0; at < fields.length; at++) {
    const field = fields[at] ?? '';
    const [, oldMode, newMode, oldId = '', newId = '', letter = ''] =
      RAW.exec(field) ?? [];
    const count = NUMSTAT.exec(field);
    if (oldMode !== undefined && newMode !== undefined) {
      const oldPath = letter === 'R' ? fields[++at] : undefined;
      const status = STATUS[letter] ?? 'modified';
      const path = fields[++at] ?? '';
      files.push({
        status,
        path,
        oldMode,
        newMode,
        oldId,
        newId,
        ...(oldPath === undefined ? {} : { oldPath }),
      });
    } else if (count !== null) {
      const path = field.slice(count[0].length);
      counts.set(path === '' ? (fields[(at += 2)] ?? '') : path, count);
    }
  }
  return files.map((file) => {
    const [, added, deleted] = counts.get(file.path) ?? [];
    const [additions, deletions] = [linesOf(added), linesOf(deleted)];
    return {
      ...file,
      path: asUtf8(file.path),
      oldId: asUtf8(file.oldId),
      newId: asUtf8(file.newId),
      ...(file.oldPath !== undefined && { oldPath: asUtf8(file.oldPath) }),
      ...(additions !== undefined &&
        deletions !== undefined && { additions, deletions }),
    };
  });
}
