import type { NO_REMOTE } from '../constants/remotes';
import type { GithubRepository } from './remote';

/** The remote whose repository is asked for pull requests, or why there is none. */
export type RemoteChoice =
  | {
      readonly kind: 'chosen';
      readonly remote: string;
      readonly repository: GithubRepository;
      /** Whether `origin` is this remote or names the same repository. */
      readonly sameAsOrigin: boolean;
      /** Whether only the addresses were looked at, not what the remote contains. */
      readonly byAddressOnly?: true;
    }
  | {
      readonly kind: 'none';
      readonly reason: (typeof NO_REMOTE)[keyof typeof NO_REMOTE];
      /** The host in question, for the two reasons about hosts. */
      readonly host?: string;
    };
