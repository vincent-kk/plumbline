import type { RemoteTarget } from '../../types/remote';
import { NO_REMOTE, REMOTE_NAME } from '../../constants/remotes';
import type { RemoteChoice } from '../../types/remoteChoice';
import { explainNoRemote } from './explainNoRemote';
import { repositoryName } from './repositoryName';

/** A remote and what its address points to. */
export interface ReadRemote {
  readonly remote: string;
  readonly target: RemoteTarget;
}

/**
 * Chooses the remote whose repository is asked (card `prt-13`): among those on supported
 * hosts `upstream`, then `origin`, then the only repository there is.
 * @param remotes - The remotes in question, as `orderRemotes` orders them.
 * @param origin - What `origin` points to, whether or not it is in question.
 */
export function chooseAmong(
  remotes: readonly ReadRemote[],
  origin: RemoteTarget | undefined,
): RemoteChoice {
  const usable = remotes.flatMap(({ remote, target }) =>
    target.support === 'supported'
      ? [{ remote, repository: target.repository }]
      : [],
  );
  const [first] = usable;
  if (first === undefined) {
    return explainNoRemote(remotes.map(({ target }) => target));
  }
  const name = repositoryName(first.repository);
  const isPreferred = Object.values<string>(REMOTE_NAME).includes(first.remote);
  if (
    !isPreferred &&
    usable.some((one) => repositoryName(one.repository) !== name)
  ) {
    return { kind: 'none', reason: NO_REMOTE.undecided };
  }
  const sameAsOrigin =
    origin?.support === 'supported' &&
    repositoryName(origin.repository) === name;
  return { kind: 'chosen', ...first, sameAsOrigin };
}
