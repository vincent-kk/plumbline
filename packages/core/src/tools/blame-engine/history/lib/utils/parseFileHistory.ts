import { COMMIT_FIELDS_COUNT } from '#core/tools/blame-engine/constants/gitTexts';
import type { FileChange } from '../../types/history';
import { changesFrom } from './changesFrom';
import { parseEntry } from './parseEntry';
import { toFileChange } from './toFileChange';

/** How many fields `FILE_HISTORY_FORM` prints of a commit before its changes: the parents come first. */
const COMMIT_FIELDS = 1 + COMMIT_FIELDS_COUNT;

/**
 * Reads the output of `log --follow` in `FILE_HISTORY_FORM`. A commit that changed only what lay below the name of the file,
 * where that was a folder, has no path.
 * @param path - The name of the file that git was asked for.
 * @param isUnsure - Whether git looked only for renamed files whose content stayed the same.
 */
export function parseFileHistory(
  output: Uint8Array,
  path: string,
  isUnsure = false,
): readonly FileChange[] {
  // Each field is a text of its own: a part that is cut from the whole output keeps all of it in memory.
  const fields = Buffer.from(output)
    .toString('latin1')
    .split('\0')
    .map((field) => Buffer.from(field, 'latin1').toString('utf8'));
  const changes: FileChange[] = [];
  const names = new Set([path]);
  // A merge that renamed the file is not in the output, so a name can be new here.
  const isOwn = (name: string) =>
    names.has(name) ||
    ![...names].some((folder) => name.startsWith(`${folder}/`));
  for (let at = 0; at + COMMIT_FIELDS <= fields.length;) {
    const [parents = '', ...own] = fields.slice(at, (at += COMMIT_FIELDS));
    const entry = parseEntry(own);
    const told = changesFrom(fields, at);
    at += told.reduce((sum, { paths }) => sum + 1 + paths.length, 0);
    const change = told.find(({ paths }) => isOwn(paths.at(-1) ?? ''));
    change?.paths.forEach((name) => names.add(name));
    if (entry !== undefined) {
      changes.push(toFileChange(entry, parents, change, isUnsure));
    }
  }
  return changes;
}
