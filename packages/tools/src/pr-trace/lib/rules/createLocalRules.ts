import type { GitError, GitRunner, Result, Sha } from '#tools/git';
import type { GithubRepository } from '#tools/github';
import { listBehindEnd, type RepoWorktree } from '#tools/repo';
import type { LocalAnswer } from '../../types/localAnswer';
import { createChainMemory } from '../commits/createChainMemory';
import { readTitles } from '../commits/readTitles';
import { chooseFromMerges } from './chooseFromMerges';
import { createMergeSearch } from './createMergeSearch';
import { readMergeTitle } from './readMergeTitle';
import { readTitleNumber } from './readTitleNumber';

const DONE = { ok: true, value: undefined } as const;
/** What brought a commit that was made on the base itself. */
const NO_MERGES = { ok: true, value: [] } as const;

/** What the rules judge commits against. */
export interface RuleTarget {
  /** The commit whose first-parent chain is the main line (card `prt-5`). */
  readonly base: Sha;
  /** Better bases, in which git did not find the commits. The end of a shallow clone can be the reason of that. */
  readonly passed?: readonly Sha[];
  /** The repository whose pull requests are wanted; absent while it is undecided. */
  readonly repository?: GithubRepository;
}

/** The local rules of card `prt-2`. */
export interface LocalRules {
  /**
   * Finds the numbers of commits without asking GitHub.
   * @param commits - Full ids of commits the repository has.
   * @param onAnswer - Called once per commit as its answer is known; `undefined` when no
   *   rule answers. It is in doubt when a shallow clone hides whether the commit came before the merges that have it here: nothing is
   *   answered then, and that is not to be kept.
   * @returns Success after every commit was announced, or the first failure; the commits
   *   not announced by then have no answer.
   */
  apply(
    wt: RepoWorktree,
    commits: readonly Sha[],
    target: RuleTarget,
    onAnswer: (
      commit: Sha,
      answer: LocalAnswer | undefined,
      isInDoubt?: boolean,
    ) => void,
    signal?: AbortSignal,
  ): Promise<Result<void, GitError>>;
  /** Forgets what was read of a worktree, whose commits have another history now. */
  forget(wt: RepoWorktree): void;
}

/**
 * Creates the local rules. They keep the first-parent chains of the bases a
 * worktree used last.
 * @param runner - Starts every git call, as background calls.
 */
export function createLocalRules(runner: GitRunner): LocalRules {
  const { chainOf, forget } = createChainMemory(runner);
  const searchMerges = createMergeSearch(runner);
  return {
    forget,
    apply: async (wt, commits, target, onAnswer, signal) => {
      const { base, passed = [], repository } = target;
      if (commits.length === 0) {
        return DONE;
      }
      const titles = await readTitles(runner, wt, commits, signal);
      if (!titles.ok) {
        return titles;
      }
      const untitled: [Sha, string][] = [];
      for (const [commit, { title }] of titles.value) {
        const number = readTitleNumber(title);
        if (number === undefined) {
          untitled.push([commit, title]);
        } else {
          onAnswer(commit, { number });
        }
      }
      if (untitled.length === 0) {
        return DONE;
      }
      const chain = await chainOf(wt, base, signal);
      if (!chain.ok) {
        return chain;
      }
      const owner = repository?.owner.toLowerCase();
      const answer = async (
        commit: Sha,
        title: string,
      ): Promise<Result<void, GitError>> => {
        const own = readMergeTitle(title);
        const isOnChain = chain.value.has(commit);
        const counts = isOnChain || owner === undefined || own?.owner === owner;
        if (own !== undefined && counts) {
          onAnswer(commit, { number: own.number });
          return DONE;
        }
        const merges = isOnChain
          ? NO_MERGES
          : await searchMerges(wt, { commit, base }, signal);
        if (!merges.ok) {
          return merges;
        }
        // It may have been there before each of them, or in a better base, where the clone ends.
        const before = merges.value.map(({ id }) => `${id}^1`);
        const isNowhere = !isOnChain && before.length === 0;
        const of = {
          commits: [commit],
          base: [...before, ...passed, ...(isNowhere ? [base] : [])],
        };
        const hidden = await listBehindEnd(runner, wt, of, signal);
        if (!hidden.ok) {
          return hidden;
        }
        if (hidden.value.length > 0) {
          onAnswer(commit, undefined, true);
          return DONE;
        }
        const mergeTitles = merges.value.map((merge) => merge.title);
        onAnswer(commit, chooseFromMerges(mergeTitles, owner, own?.number));
        return DONE;
      };
      const results = await Promise.all(
        untitled.map(([commit, title]) => answer(commit, title)),
      );
      return results.find((result) => !result.ok) ?? DONE;
    },
  };
}
