/** The remotes that are asked before any other, in this order (card `prt-13`). */
export const REMOTE_NAME = { upstream: 'upstream', origin: 'origin' } as const;

/** Why the addresses name no remote to ask. */
export const NO_REMOTE = {
  /** Several remotes are on supported hosts, and none is `upstream` or `origin`. */
  undecided: 'remote-undecided',
  /** An SSH alias may stand for GitHub; the alias setting can say so. */
  hostUndecided: 'host-undecided',
  unsupportedHost: 'unsupported-host',
  /** There is no remote, or only local paths and addresses GitHub does not use. */
  noGithub: 'no-github-remote',
} as const;
