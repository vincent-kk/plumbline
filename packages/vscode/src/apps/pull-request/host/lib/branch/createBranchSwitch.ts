import type { CheckedOut, RepoWorktree } from '@plumbline/core/tools/repo';
import type { CheckoutEnd, PlaceBefore } from '../../types/checkout';
import type { OpenState } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import type { BranchButton, Told, ToPage } from '../../types/toPage';
import { attempt } from '../state/attempt';
import { pullName } from '../state/pullName';
import { buttonOf } from './buttonOf';
import { endTold } from './endTold';
import { targetOf } from './targetOf';

type Dependencies = Pick<
  ReviewDependencies,
  'checkout' | 'mayWrite' | 'nowSeconds'
>;

/** The second press of a double click comes sooner, and is not meant to stop what the first one began. */
const STOPS_AFTER_SECONDS = 0.5;

/** Checks out the branch of the pull request that is read, and what was before. */
export interface BranchSwitch {
  /**
   * Follows what is checked out in the worktree of a pull request, by whomever it is changed.
   * @param open - The one that is read; nothing ends it.
   */
  follow(open: OpenState | undefined): void;
  /** What the page is told of it. */
  told(open: OpenState): Extract<ToPage, { kind: 'branch' }>;
  /**
   * Does what the button offers, or stops that while a remote is waited for. It never rejects.
   * @returns What was not done; nothing when all was, or when the button offers something else by now.
   */
  press(
    open: OpenState,
    act: 'switch' | 'back' | 'stop',
  ): Promise<Told | undefined>;
  /** Stops waiting for a remote, and follows nothing any more. */
  dispose(): void;
}

/** The worktree that is followed. */
interface Followed {
  readonly worktree: RepoWorktree;
  readonly watching: { dispose(): void };
  readonly reading: AbortController;
  /** Missing until it was read, and while it cannot be. */
  here?: CheckedOut | undefined;
  /** How often it was read, so that an answer which a later one overtook does not count. */
  reads: number;
  /** The reading that began last. */
  latest?: Promise<void>;
}

/** A press that is not done yet. */
interface Press {
  /** What it does, which can be for another pull request than the one that is shown by now. */
  readonly button: BranchButton;
  readonly stopping: AbortController;
  readonly began: number;
}

/** Whether what was to be checked out does not exist any more. */
const isGone = (end: CheckoutEnd) =>
  end.kind === 'refused' && end.reason === 'not-found';

/**
 * Creates it with nothing to follow.
 * @param changed - Called whenever `told` can say something else.
 */
export function createBranchSwitch(
  { checkout, mayWrite, nowSeconds }: Dependencies,
  changed: () => void,
): BranchSwitch {
  let followed: Followed | undefined;
  /** By the git folder of the worktree that is being switched. */
  const running = new Map<string, Press>();
  /** What the last press did not do, and for which pull request. */
  let last: { readonly name: string; readonly told: Told } | undefined;

  const readOnce = async (one: Followed): Promise<void> => {
    const { reading, worktree } = one;
    const turn = (one.reads += 1);
    const found = await attempt(() => checkout.read(worktree, reading.signal));
    if (reading.signal.aborted) {
      return;
    }
    if (turn !== one.reads) {
      return one.latest;
    }
    const before = JSON.stringify(one.here);
    const here = found.ok ? found.value : undefined;
    one.here = here;
    const isIdle = !running.has(worktree.gitDir);
    const place = isIdle ? checkout.before(worktree) : undefined;
    // Who left the branch by another way and comes back to it did not come from there. A rebase only passes a commit.
    if (place && here?.kind === 'branch' && here.name !== place.on) {
      checkout.keepBefore(worktree);
    }
    if (JSON.stringify(here) !== before) {
      if (isIdle) {
        last = undefined;
      }
      changed();
    }
  };
  /** Reads what is checked out; it ends when the newest answer is there. */
  const read = (one: Followed) => (one.latest = readOnce(one));
  /** The way back, which counts only on the branch that the button switched to. */
  const wayBack = ({ here, worktree }: Followed): PlaceBefore | undefined => {
    const before = checkout.before(worktree);
    return here?.kind === 'branch' && here.name === before?.on
      ? before
      : undefined;
  };
  const buttonIn = (open: OpenState) =>
    followed?.worktree.gitDir === open.place.worktree.gitDir
      ? buttonOf(open, followed.here, wayBack(followed))
      : undefined;
  const run = async (
    open: OpenState,
    one: Followed,
    act: 'switch' | 'back',
    signal: AbortSignal,
  ): Promise<Told | undefined> => {
    // A watch can be late, and the way back is to lead to where the user is now.
    await read(one);
    const { here, worktree } = one;
    const before = wayBack(one);
    const target =
      act === 'switch'
        ? targetOf(open)
        : before && ({ kind: 'back', to: before.from } as const);
    if (
      target === undefined ||
      here === undefined ||
      buttonOf(open, here, before)?.act !== act
    ) {
      return undefined;
    }
    const name = 'name' in target ? target.name : (before?.on ?? '');
    const { host } = open.place.repository;
    if (!mayWrite()) {
      const refused = { kind: 'refused', reason: 'not-trusted' } as const;
      return endTold(refused, name, host, nowSeconds());
    }
    const end = await checkout
      .go(worktree, target, signal)
      .catch(() => ({ kind: 'failed', text: '' }) as const);
    if (end.kind === 'done') {
      // From one pull request to the next, the way back still leads to where the user came from.
      const from = before?.from ?? here;
      const isThere = from.kind === 'branch' && from.name === name;
      checkout.keepBefore(
        worktree,
        act === 'switch' && !isThere ? { on: name, from } : undefined,
      );
    }
    if (act === 'back' && isGone(end)) {
      checkout.keepBefore(worktree);
    }
    return endTold(end, name, host, nowSeconds());
  };
  const follow = (open: OpenState | undefined) => {
    const worktree = open?.opened && open.place.worktree;
    if (followed?.worktree.gitDir === worktree?.gitDir) {
      return;
    }
    followed?.watching.dispose();
    followed?.reading.abort();
    followed = undefined;
    if (worktree !== undefined) {
      const one: Followed = {
        ...{ worktree, reading: new AbortController(), reads: 0 },
        watching: checkout.watch(worktree, () => void read(one)),
      };
      followed = one;
      void read(one);
    }
  };
  return {
    follow,
    told: (open) => {
      const present = running.get(open.place.worktree.gitDir);
      const button = present?.button ?? buttonIn(open);
      const isOurs = last?.name === pullName(open);
      return {
        ...{ kind: 'branch', ...(button && { button }) },
        isSwitching: present !== undefined,
        ...(isOurs && last && { told: last.told }),
      };
    },
    press: async (open, act) => {
      const { gitDir } = open.place.worktree;
      const one = followed;
      const present = running.get(gitDir);
      if (act === 'stop') {
        if (present && nowSeconds() - present.began >= STOPS_AFTER_SECONDS) {
          present.stopping.abort();
        }
        return undefined;
      }
      const button = buttonIn(open);
      if (one === undefined || present || button?.act !== act) {
        return undefined;
      }
      const stopping = new AbortController();
      running.set(gitDir, { button, stopping, began: nowSeconds() });
      last = undefined;
      changed();
      const told = await run(open, one, act, stopping.signal);
      // The page can have been left and shown again meanwhile, so that something else is followed than at the press.
      if (followed?.worktree.gitDir === gitDir) {
        await read(followed);
      }
      running.delete(gitDir);
      last = told && { name: pullName(open), told };
      changed();
      return told;
    },
    dispose: () => {
      follow(undefined);
      running.forEach(({ stopping }) => stopping.abort());
    },
  };
}
