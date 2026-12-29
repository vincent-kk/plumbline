import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
} from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { GraphChanges, GraphOperation } from '../../types/graphChanges';
import { GIT_NOTE, GIT_NOTE_REF } from '../../constants/gitNotes';

type Trace = readonly [name: string, operation: GraphOperation];

/** References in all but name: a reftable repository keeps them in its tables. */
const PICKED: readonly Trace[] = [
  [GIT_NOTE_REF.picked, 'cherry-pick'],
  [GIT_NOTE_REF.reverted, 'revert'],
];
/**
 * The files git keeps in a worktree's git folder while something is not ended, the ones that
 * decide first: a rebase picks and merges too, and its folder can hold patches from mail.
 */
const TRACES: readonly Trace[] = [
  [GIT_NOTE.rebaseMerge, 'rebase'],
  [`${GIT_NOTE.rebaseApply}/applying`, 'am'],
  [GIT_NOTE.rebaseApply, 'rebase'],
  [GIT_NOTE_REF.merged, 'merge'],
  ...PICKED,
];
const BISECT: readonly Trace[] = [['BISECT_LOG', 'bisect']];

/** The first word in the list of several commits, by which it is known what is done with them. */
const SEQUENCES: ReadonlyMap<string, GraphOperation> = new Map([
  ['pick', 'cherry-pick'],
  ['revert', 'revert'],
]);

/** Those that git can do with several commits from its list. */
const LISTED: readonly (GraphOperation | undefined)[] = [
  'cherry-pick',
  'revert',
];

/** The folder of the common folder that only a reftable repository has. */
const REFTABLE_FOLDER = 'reftable';

const exists = (file: string) =>
  fs.access(file).then(
    () => true,
    () => false,
  );

/** Gives the operation of the first trace that is there. */
const firstOf = async (
  traces: readonly Trace[],
  isThere: (name: string) => Promise<boolean>,
) => {
  const found = await Promise.all(traces.map(([name]) => isThere(name)));
  return traces[found.indexOf(true)]?.[1];
};

/**
 * Finds what git is in the middle of in a worktree. Git is asked only in a reftable repository,
 * in background calls.
 * @returns Its name, and whether git has a list of several commits for it; empty when there is nothing.
 */
export async function readOperation(
  runner: GitRunner,
  { root, gitDir, commonDir }: RepoWorktree,
  signal?: AbortSignal,
): Promise<Pick<GraphChanges, 'operation' | 'isSeveral'>> {
  const isFile = (name: string) => exists(path.join(gitDir, name));
  const isReference = async (name: string) => {
    const { verify, verifyQuietly } = GIT_OPTION;
    const args = [GIT_SUBCOMMAND.revParse, verify, verifyQuietly, name];
    return (await runner.run({ root }, args, { background: true, signal })).ok;
  };
  const hasTables = await exists(path.join(commonDir, REFTABLE_FOLDER));
  const isInTables = async (name: string) => hasTables && isReference(name);
  const todo = await fs
    .readFile(path.join(gitDir, GIT_NOTE.sequence), 'utf8')
    .catch(() => undefined);
  const [next = ''] = (todo ?? '').split(' ');
  const operation =
    (await firstOf(TRACES, isFile)) ??
    (await firstOf(PICKED, isInTables)) ??
    // After the commit of a solved conflict, only the list of the others is left.
    SEQUENCES.get(next) ??
    (await firstOf(BISECT, isFile));
  // git writes no list for a single one.
  const isSeveral = todo !== undefined && LISTED.includes(operation);
  return {
    ...(operation && { operation }),
    ...(isSeveral && { isSeveral }),
  };
}
