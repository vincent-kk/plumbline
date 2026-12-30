import type { ApiHost } from '#tools/github';
import type { LOOKUP_STATE } from '../constants/traces';
import type { KnownPull } from './knownPull';
import type { LocalAnswer } from './localAnswer';
import type { PullChoice } from './pullChoice';
import type { Placement } from './placement';

/** Everything the tracer remembers about one commit of a worktree. */
export interface TraceRecord {
  /** The remote that is asked, or why there is none. */
  readonly choice?: Placement;
  /** Whether `choice` belongs to the present references. */
  readonly isPlaced: boolean;
  /** Whether the shared cache was read for the present references. */
  readonly isStoreRead?: boolean;
  /** Whether `choice` is for the user's request only: nothing says the remote has the commit. */
  readonly isForUser?: boolean;
  /**
   * Set while `choice` is asked a last time about a commit that left every remote: what it
   * becomes when no pull request is named any more.
   */
  readonly fallback?: Placement;
  /**
   * For a commit nobody is asked about: the host of a github.com remote beside it, where its
   * author may have a picture.
   */
  readonly authorHost?: ApiHost;
  /** Present once the local rules ran, also when none of them answered. */
  readonly local?: {
    readonly answer?: LocalAnswer;
    readonly isStored: boolean;
    /** Set when a shallow clone hides the answer, which the whole history has. */
    readonly isInDoubt?: true;
  };
  /** Whether the local rules still have to answer, though GitHub did. */
  readonly isSearchOpen?: boolean;
  readonly github?: {
    readonly choice: PullChoice;
    /** The pull requests that contain the commit, the chosen one first. */
    readonly pulls: readonly KnownPull[];
    readonly isStored: boolean;
    /** When GitHub was asked, in Unix seconds. */
    readonly askedAt: number;
    /** The address of the picture of the commit's author, when GitHub gave it. */
    readonly picture?: string;
    /** Whether the answer belongs to the present references. */
    readonly isCurrent: boolean;
  };
  readonly state?: (typeof LOOKUP_STATE)[keyof typeof LOOKUP_STATE];
  /** While `state` comes from a limit of GitHub: when it ends, in Unix seconds. */
  readonly limitedUntil?: number;
  /** After a failure of git: when it may be tried again, in Unix seconds. */
  readonly retryAt?: number;
}
