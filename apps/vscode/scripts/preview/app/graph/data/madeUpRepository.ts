import type { GraphChanges } from '@plumbline/core/src/features/graph/data/types/graphChanges';
import type { GraphRefs } from '@plumbline/core/src/features/graph/data/types/graphRefs';
import type { Distance } from '../types';

/** A made-up commit. */
export interface MadeUpCommit {
  readonly commit: string;
  readonly parents: readonly string[];
  readonly subject: string;
  readonly author: string;
  /** In Unix seconds, for the author and the committer. */
  readonly at: number;
  readonly isStash?: true;
  /** A shallow clone left its parents out. */
  readonly isCut?: true;
  /** What its message says below the title; the usual words when omitted. */
  readonly body?: string;
  /** The files that it changed; some of the usual ones when omitted. */
  readonly files?: readonly (readonly [
    path: string,
    status: 'added' | 'deleted' | 'modified' | 'renamed',
  ])[];
  /** Another pull request that has it, besides the one of its row. */
  readonly otherPull?: { readonly number: number; readonly title: string };
}

/** A pull request, as GitHub tells of it. */
export interface MadeUpPull {
  readonly number: number;
  readonly state: 'open' | 'merged' | 'closed';
  /** That of the commit it ended with, unless it has its own. */
  readonly title?: string;
}

/** A made-up repository. */
export interface MadeUpRepository {
  readonly name: string;
  /** The newest first, children before their parents. */
  readonly commits: readonly MadeUpCommit[];
  readonly refs: GraphRefs;
  readonly changes: GraphChanges;
  readonly pulls: ReadonlyMap<string, MadeUpPull>;
  readonly distance?: Distance;
  /** The whole name of what the present branch follows, once its remote has that no more. */
  readonly goneUpstream?: string;
  readonly isUnindexed?: true;
  /** The messages of the commits that are squashed; their titles without it. */
  readonly message?: string;
  /** git could not look for a repository: for another one, or for this one, which is then not shown. */
  readonly unfound?: 'another' | 'this';
}
