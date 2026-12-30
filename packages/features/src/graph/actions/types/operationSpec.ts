import type { GraphChanges, GraphHead, GraphRefs } from '#features/graph/data';
import type { Sha, WriteCall } from '@plumbline/tools/git';
import type { CommonFacts, CountedFacts, Followed } from './facts';
import type { OperationName, Operations, PushedRef } from './operations';
import type { RawCommit } from './rawCommit';
import type { StepName } from './stepName';

/** A commit with one parent, or none for the first of all. */
export interface ChainCommit {
  readonly commit: Sha;
  readonly parent?: Sha;
}

/**
 * Reads what operations need to know, each thing at most once. Every function rejects with a
 * `GitRunError` when git fails.
 */
export interface FactReader {
  /** The folder all worktrees of the repository share. */
  readonly commonDir: string;
  common(): Promise<CommonFacts>;
  refs(): Promise<GraphRefs>;
  changes(): Promise<GraphChanges>;
  /** Counts the files in conflict, as `changes` does, without a look at the others. */
  conflicted(): Promise<number>;
  /** Gives the commit of changes that git put away for a merge, while it notes them. */
  putAway(): Promise<Sha | undefined>;
  /** Gives the commit where the branch was that git is rebasing. */
  rebasedFrom(): Promise<Sha | undefined>;
  /**
   * Gives the whole name where `HEAD` of a remote leads, as the last clone or fetch wrote it; nothing when none did. Ask
   * `isDefaultThere` which branch that is.
   */
  defaultBranchOf(remote: string): Promise<string | undefined>;
  /** Gives the address a remote is fetched from. */
  addressOf(remote: string): Promise<string>;
  /**
   * Gives the commit where the present branch left a remote-tracking one, also when that was
   * rewritten since; nothing when that cannot be told.
   */
  forkPoint(ref: string): Promise<Sha | undefined>;
  /** The names of the remotes that have an address. */
  remotes(): Promise<readonly string[]>;
  /** Gives every value of a setting, the one that counts last. */
  setting(key: string): Promise<readonly string[]>;
  /** Tells whether all commits that lead to `commit` lead to `of` too. */
  isAncestor(commit: Sha, of: Sha): Promise<boolean>;
  /** Gives the object a whole reference name leads to, which for some tags is not a commit. */
  objectOf(ref: string): Promise<Sha>;
  parentsOf(commit: Sha): Promise<readonly Sha[]>;
  /**
   * Lists the commits from `HEAD` back to a commit, the newest first, along the first parents.
   * It refuses when the commit is not there, when one of them is a merge, or when `HEAD` is on no
   * branch.
   */
  chainTo(commit: Sha): Promise<readonly ChainCommit[]>;
  /**
   * Lists the last commits of the present branch, the newest first, or fewer when there are no
   * more. It refuses as `chainTo` does, and where a shallow clone ends within them.
   */
  newest(count: number): Promise<readonly ChainCommit[]>;
  /** Reads commits as they are stored, in the order given. */
  rawCommits(commits: readonly Sha[]): Promise<readonly RawCommit[]>;
  /** Names those of the hooks that are there and would run. */
  hooks(names: readonly string[]): Promise<readonly string[]>;
  /** Lists the commits of `HEAD` that do not lead to `commit`, and counts the merges in them. */
  since(
    commit: Sha,
  ): Promise<{ readonly commits: readonly Sha[]; readonly merges: number }>;
  /**
   * Gives those of some commits of one line, the newest first, that a remote-tracking branch leads to. It refuses when a shallow clone
   * hides that.
   */
  onRemotes(commits: readonly Sha[]): Promise<readonly Sha[]>;
  /** Counts the commits only `ours` has, and those only `theirs` has. */
  distance(ours: Sha, theirs: Sha): Promise<CountedFacts>;
  /** Tells whether `of` can lead to a commit although `isAncestor` says no, since a shallow clone ends before that. */
  canBeAncestor(commit: Sha, of: Sha): Promise<boolean>;
  /** Refuses where a shallow clone ends at a commit: git takes it for the first one, whose change is every file. */
  requireParent(commit: Sha): Promise<void>;
  /**
   * Refuses when a shallow clone hides which commits `head` has and `base` has not, before they are made again.
   * @param onto - What they are made again on, when it is not `base`: it can have some of them already too.
   */
  requireRange(base: Sha, head: Sha, onto?: Sha): Promise<void>;
}

/** Runs the calls of one operation, one after the other. */
export interface StepRunner {
  /** As `FactReader.commonDir`. */
  readonly commonDir: string;
  /**
   * Runs a call, and ends the whole run unless it ends well.
   * @param typed - What a user types for the same in a terminal, when it talks to a remote.
   * @returns What git printed.
   */
  run(
    name: StepName,
    call: WriteCall,
    typed?: readonly string[],
  ): Promise<Uint8Array>;
  /**
   * As `run`, for a call that ends well also when it did not do all.
   * @returns What git and the hooks said, without credentials; empty when they said nothing.
   */
  runTold(name: StepName, call: WriteCall): Promise<string>;
  /**
   * Runs a push, and ends the whole run unless every address took every reference.
   * @returns What each address did.
   */
  push(
    name: StepName,
    call: WriteCall,
    typed: readonly string[],
  ): Promise<readonly PushedRef[]>;
  /**
   * Runs a call that only makes objects, and gives how it ended also when git found that it cannot
   * be done.
   */
  compute(call: WriteCall): Promise<{
    readonly exitCode: number;
    readonly stdout: Uint8Array;
    /** Ends the run with what git said, when that is not one of the ends that the caller knows. */
    readonly giveUp: () => never;
  }>;
  /** As `FactReader.rawCommits`, for commits made during the run. */
  rawCommits: FactReader['rawCommits'];
  /**
   * Ends the run because only a terminal can do it.
   * @param typed - The command for it.
   */
  handOver(typed: readonly string[]): never;
  /** As `FactReader.distance`, for commits that came during the run. */
  distance: FactReader['distance'];
  /** As `FactReader.requireRange`, for commits that came during the run. */
  requireRange: FactReader['requireRange'];
  /** Makes the index know the times of the files. It fails for nothing, as while files are in conflict. */
  refreshIndex(): Promise<void>;
  /** As `FactReader.addressOf`. */
  addressOf: FactReader['addressOf'];
  /** Tells whether the last fetch brought a reference of a remote. When it did not, the remote can have it all the same. */
  wasFetched(followed: Omit<Followed, 'ref'>): Promise<boolean>;
  /** Gives the commit of `HEAD` as it is now. */
  head(): Promise<Sha>;
  /** Gives the references as they are now. */
  refs(): Promise<GraphRefs>;
}

/** What one operation reads, refuses and runs. `refuse` of `lib/engine` ends either function. */
export interface OperationSpec<N extends OperationName> {
  /** It changes the files or `HEAD`, so git must be in the middle of nothing. */
  readonly needsRest: boolean;
  /**
   * One of its calls joins histories, or brings changes back, so git can leave files in conflict. Those that were before are counted
   * first then, to tell the new ones from them.
   */
  readonly canConflict: boolean;
  /** Reads the facts beside those every operation has. */
  facts(
    read: FactReader,
    input: Operations[N]['input'],
  ): Promise<Omit<Operations[N]['facts'], keyof CommonFacts>>;
  run(
    steps: StepRunner,
    of: Pick<Operations[N], 'input' | 'facts' | 'choice'>,
  ): Promise<Operations[N]['done']>;
  /**
   * Tells whether `HEAD` is where it was to go although git ended with an error, as when a hook failed that
   * runs after a switch: only a switch gives the end of that hook as its own.
   */
  switched?(
    head: GraphHead,
    of: Pick<Operations[N], 'input' | 'choice'>,
  ): Operations[N]['done'] | undefined;
}
