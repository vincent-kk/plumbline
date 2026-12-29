import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  readRecords,
  type GitError,
  type Result,
  type Sha,
} from '#core/tools/git';
import {
  COMMIT_FIELDS_COUNT,
  COMMIT_FIELDS_FORMAT,
} from '#core/tools/blame-engine/constants/gitTexts';
import type { FileChange } from '../../types/history';
import type { Ask, PathChange } from '../../types/sideWalk';
import { parseEntry } from '../utils/parseEntry';
import { toFileChange } from '../utils/toFileChange';

/** The parents of a commit and its fields. */
const FORM = COMMIT_FIELDS_FORMAT.replace('--format=', '--format=%P%x00');

/** Reads the names, times and messages of the commits that changed the file, in one call and in their order. */
export async function readEntries(
  ask: Ask,
  changes: readonly (readonly [Sha, PathChange])[],
  isUnsure: boolean,
): Promise<Result<readonly FileChange[], GitError>> {
  if (changes.length === 0) {
    // Without a commit `log` would show that of `HEAD`.
    return { ok: true, value: [] };
  }
  const { beforePaths, encodingUtf8, noWalk, nulTerminated, useMailmap } =
    GIT_OPTION;
  const read = await ask([
    ...[GIT_SUBCOMMAND.log, noWalk, useMailmap, encodingUtf8, nulTerminated],
    ...[FORM, ...changes.map(([commit]) => commit), beforePaths],
  ]);
  if (!read.ok) {
    return read;
  }
  const records = readRecords(read.value, 1 + COMMIT_FIELDS_COUNT);
  const value = records.flatMap(([parents = '', ...fields], at) => {
    const entry = parseEntry(fields);
    const [, change] = changes[at] ?? [];
    return entry === undefined
      ? []
      : [toFileChange(entry, parents, change, isUnsure)];
  });
  return { ok: true, value };
}
