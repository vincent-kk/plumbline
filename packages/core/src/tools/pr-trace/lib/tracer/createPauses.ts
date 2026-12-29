import {
  type GithubFailure,
  type GithubRepository,
  limitSeconds,
  repositoryName,
  waitFor,
  waitLeft,
  type Wait,
} from '#core/tools/github';
import { LOOKUP_STATE, RETRY_AFTER_SECONDS } from '../../constants/traces';
import type { TraceRecord } from '../../types/traceRecord';

/** What a record says of a pause. */
type PauseState = Pick<TraceRecord, 'state' | 'limitedUntil'>;

/** The repositories and hosts that are not asked for a while. */
export interface Pauses {
  /** Gives what to show while the lookups of a repository are stopped. */
  find(repository: GithubRepository): PauseState | undefined;
  /**
   * Stops them for a failure that ended a lookup: until `clear` for a missing permission,
   * until GitHub's time for a limit, else for a while.
   * @param isRepeat - Whether the end of an earlier limit started that lookup.
   * @returns What to show for the commits left without an answer.
   */
  start(
    repository: GithubRepository,
    failure: GithubFailure,
    isRepeat?: boolean,
  ): PauseState;
  /**
   * Whether the end of a limit may start lookups of a repository: not when only such lookups
   * met the last limit of its host.
   */
  mayRepeat(repository: GithubRepository): boolean;
  /** When the first of the limits in force ends, in Unix seconds. */
  limitEnd(): number | undefined;
  /** Ends the pause for the user's request; one for a limit stays. */
  end(repository: GithubRepository): void;
  clear(): void;
}

/** A pause: what a record says of it, but for its end. */
interface Pause {
  readonly state: PauseState['state'];
  readonly wait: Wait;
  /** Only the end of a limit is told. */
  readonly isLimit: boolean;
}

const shownOf = ({ isLimit, state, wait }: Pause): PauseState => ({
  ...{ state, limitedUntil: isLimit ? wait.until : undefined },
});

/**
 * Creates the memory of pauses.
 * @param nowSeconds - Gives the time in Unix seconds.
 */
export function createPauses(nowSeconds: () => number): Pauses {
  const pauses = new Map<string, Pause>();
  /** The hosts whose last limit was met only by lookups the end of a limit started. */
  const repeated = new Set<string>();
  /** Gives the pause that is in force; one that a clock set back made longer counts from now. */
  const inForce = (name: string): Pause | undefined => {
    const pause = pauses.get(name);
    const wait = waitLeft(pause?.wait, nowSeconds());
    if (pause === undefined || wait === undefined) {
      return undefined;
    }
    const present = { ...pause, wait };
    pauses.set(name, present);
    return present;
  };
  const findBy = (name: string) => {
    const pause = inForce(name);
    return pause && shownOf(pause);
  };
  const begin = (name: string, pause: Pause) => {
    pauses.set(name, pause);
    return shownOf(pause);
  };
  return {
    find: (repository) =>
      findBy(repository.host) ?? findBy(repositoryName(repository)),
    start: (repository, failure, isRepeat = false) => {
      const now = nowSeconds();
      if (failure.kind === 'rate-limited') {
        const { host } = repository;
        const known = inForce(host);
        if (!isRepeat) {
          repeated.delete(host);
        } else if (known === undefined) {
          repeated.add(host);
        }
        const said = limitSeconds(failure, now) ?? 0;
        const wait = waitFor(said > 0 ? said : RETRY_AFTER_SECONDS, now);
        const isLater = known === undefined || known.wait.until < wait.until;
        return begin(host, {
          state: LOOKUP_STATE.unreachable,
          ...{ isLimit: true, wait: isLater ? wait : known.wait },
        });
      }
      const isAuth = failure.kind === LOOKUP_STATE.authRequired;
      return begin(repositoryName(repository), {
        state: isAuth ? LOOKUP_STATE.authRequired : LOOKUP_STATE.unreachable,
        ...{ isLimit: false },
        wait: waitFor(isAuth ? Infinity : RETRY_AFTER_SECONDS, now),
      });
    },
    mayRepeat: ({ host }) => !repeated.has(host),
    limitEnd: () => {
      const ends = [...pauses.keys()]
        .map(inForce)
        .flatMap((pause) => (pause?.isLimit ? [pause.wait.until] : []));
      return ends.length === 0 ? undefined : Math.min(...ends);
    },
    end: (repository) => pauses.delete(repositoryName(repository)),
    clear: () => pauses.clear(),
  };
}
