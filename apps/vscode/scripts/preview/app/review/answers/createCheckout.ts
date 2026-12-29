import type {
  Checkout,
  CheckoutEnd,
  PlaceBefore,
} from '#vscode/features/pull-request/host/types/checkout';
import type { CheckedOut } from '@plumbline/core/tools/repo';
import type { ReviewCase } from '../reviewCase';

/** What git says when it would write over a change. */
const REFUSED: CheckoutEnd = {
  kind: 'failed',
  text: 'error: Your local changes to the following files would be overwritten by checkout:\n\tsrc/doors/hinge.ts\nPlease commit your changes or stash them before you switch branches.\nAborting\n',
};

/** What comes of a wait for a remote that the user ended. */
const STOPPED: CheckoutEnd = {
  kind: 'not-fetched',
  failure: { kind: 'cancelled' },
};

/**
 * Makes up a worktree in which branches can be checked out. It has no files.
 * @param wait - Ends once a git with a remote would have answered.
 */
export function createCheckout(
  { checkedOut = 'main', detachedAt, switching }: ReviewCase,
  wait: () => Promise<unknown>,
): Checkout {
  let here: CheckedOut =
    detachedAt === undefined
      ? { kind: 'branch', name: checkedOut }
      : { kind: 'commit', id: detachedAt };
  let before: PlaceBefore | undefined;
  return {
    read: async () => ({ ok: true, value: here }),
    has: async () => here.kind === 'branch' && here.name !== checkedOut,
    // Nobody else changes it.
    watch: () => ({ dispose: () => undefined }),
    go: async (_wt, target, signal) => {
      if (switching === 'never-ends') {
        await new Promise((done) => signal.addEventListener('abort', done));
        return STOPPED;
      }
      await wait();
      if (switching === 'refused') {
        return REFUSED;
      }
      if (switching === 'way-back-gone' && target.kind === 'back') {
        return { kind: 'refused', reason: 'not-found' };
      }
      here =
        target.kind === 'back'
          ? target.to
          : { kind: 'branch', name: target.name };
      return { kind: 'done' };
    },
    before: () => before,
    keepBefore: (_wt, place) => {
      before = place;
    },
  };
}
