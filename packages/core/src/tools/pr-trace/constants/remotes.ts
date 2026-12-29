import { NO_REMOTE } from '#core/tools/github';

/** Why no remote is asked about a commit. */
export const NOT_ASKED = {
  ...NO_REMOTE,
  /** No remote-tracking reference contains the commit, as of the last fetch. */
  notOnRemote: 'not-on-remote',
} as const;
