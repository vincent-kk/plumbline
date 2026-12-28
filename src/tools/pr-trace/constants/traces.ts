import { NOT_ASKED } from './remotes';

/** How much a shown answer is worth (card `len-24`). */
export const PULL_GRADE = {
  confirmed: 'confirmed',
  unconfirmed: 'unconfirmed',
  /** GitHub names a pull request that is open, not merged. */
  open: 'open',
  /** GitHub names no pull request. */
  none: 'none',
} as const;

/** What the lookup of a commit is doing, or what stopped it. */
export const LOOKUP_STATE = {
  lookingUp: 'looking-up',
  /** GitHub could not be asked: the network, a server error or a limit. */
  unreachable: 'unreachable',
  authRequired: 'auth-required',
} as const;

/** Why there is no answer, or no better one (card `len-24`). */
export const CIRCUMSTANCE = {
  ...LOOKUP_STATE,
  /** It has a remote to ask, and nobody asked. */
  notLookedUp: 'not-looked-up',
  notOnRemote: NOT_ASKED.notOnRemote,
  remoteUndecided: NOT_ASKED.undecided,
  hostUndecided: NOT_ASKED.hostUndecided,
  unsupportedHost: NOT_ASKED.unsupportedHost,
} as const;

/** How far the lookup of a commit goes; each step contains those before it. */
export const LOOKUP_DEPTH = {
  /** The remote and the shared cache. */
  stored: 0,
  /** The local rules as well. */
  local: 1,
  /** GitHub as well. */
  github: 2,
} as const;

/** The most pull requests a trace tells of. */
export const SHOWN_PULLS_MAX = 3;

/**
 * How far the time a commit was written may be from the merge of the pull request its title names,
 * for a commit that was rewritten after the merge.
 */
export const REWRITTEN_WITHIN_SECONDS = 60;

/** How long a failure keeps the same work from being tried again; not measured. */
export const RETRY_AFTER_SECONDS = 60;

/** How long a repository is asked for no picture alone after a failure; the numbers do not wait. Not measured. */
export const PICTURE_REST_SECONDS = 300;
