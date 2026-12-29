import {
  GIT_DIFF_FORM,
  GIT_ERROR,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitError,
  type GitRunner,
  type Result,
  type Worktree,
} from '@plumbline/tools/git';
import type {
  ChangedFile,
  PullDiff,
  PullDiffFailure,
} from '../../types/pullDiff';
import { gitFailure } from '../gitFailure';
import { readRules } from './readRules';

/** Lists the paths alone; without renames both names of a renamed file are judged. */
const PATHS = ['--name-only', GIT_OPTION.nulTerminated];

/** Tells whether git refused a rule, rather than failed at the commits. */
const isAboutRule = (error: GitError) =>
  error.kind === GIT_ERROR.fatal &&
  error.stderr.includes('is outside repository');

/**
 * Leaves out the files that the rules exclude.
 * @param rules - Globs as the user wrote them; blank ones are ignored.
 * @returns The files that stay, in their order and as they were; or why they could not be judged.
 */
export async function visibleFiles(
  runner: GitRunner,
  wt: Worktree,
  {
    base,
    facts,
    files,
  }: Pick<PullDiff, 'base' | 'files'> & {
    readonly facts: Pick<PullDiff['facts'], 'head'>;
  },
  rules: readonly string[],
  signal?: AbortSignal,
): Promise<Result<readonly ChangedFile[], PullDiffFailure>> {
  const exclude = readRules(rules);
  if (exclude === undefined) {
    return { ok: false, error: { kind: 'rule-unsupported' } };
  }
  if (exclude.length === 0) {
    return { ok: true, value: files };
  }
  const listed = await runner.runPathFiltered(
    wt,
    [
      GIT_SUBCOMMAND.diff,
      ...PATHS,
      ...GIT_DIFF_FORM,
      GIT_OPTION.noRenames,
      base,
      facts.head,
    ],
    { include: [], exclude },
    { background: true, signal },
  );
  if (!listed.ok) {
    return {
      ok: false,
      error: isAboutRule(listed.error)
        ? { kind: 'rule-refused' }
        : gitFailure(listed.error),
    };
  }
  const kept = new Set(Buffer.from(listed.value).toString('utf8').split('\0'));
  return { ok: true, value: files.filter(({ path }) => kept.has(path)) };
}
