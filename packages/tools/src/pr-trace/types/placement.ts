import type { RemoteChoice } from '#tools/github';
import type { NOT_ASKED } from '../constants/remotes';

/** The remote that is asked about a commit, or why none is. */
export type Placement =
  | (Extract<RemoteChoice, { kind: 'chosen' }> & {
      /** Set when a better remote can have the commit too, before the end of a shallow clone: its "none" is no sure one. */
      readonly isUnsure?: true;
    })
  | {
      readonly kind: 'none';
      readonly reason: (typeof NOT_ASKED)[keyof typeof NOT_ASKED];
      /** The host in question, for the two reasons about hosts. */
      readonly host?: string;
    };
