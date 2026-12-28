import type { RemoteTarget } from '../../types/remote';
import { NO_REMOTE } from '../../constants/remotes';
import type { RemoteChoice } from '../../types/remoteChoice';

/**
 * Tells why none of the remotes can be asked.
 * @param targets - What each remote points to; none is supported.
 * @returns The reason the user can do most about: an alias, then a foreign host.
 */
export function explainNoRemote(
  targets: readonly RemoteTarget[],
): RemoteChoice {
  for (const target of targets) {
    if (target.support === 'unresolved-alias') {
      const { host } = target;
      return { kind: 'none', reason: NO_REMOTE.hostUndecided, host };
    }
  }
  for (const target of targets) {
    if (target.support === 'unsupported-host') {
      const { host } = target;
      return { kind: 'none', reason: NO_REMOTE.unsupportedHost, host };
    }
  }
  return { kind: 'none', reason: NO_REMOTE.noGithub };
}
