import type { ChosenRefs, Distance } from '@plumbline/core/features/graph/data';
import type { HostMessage } from '../../types/hostMessage';

/** Tells the page the references, with what is known of them besides. */
export interface RefsTeller {
  onRefs(chosen: ChosenRefs): void;
  onRemotes(remotes: readonly string[]): void;
  /** @param gone - The whole name of what the branch follows, when its remote has that no more. */
  onDistance(distance: Distance | undefined, gone?: string): void;
  /** What was told last. */
  told(): Extract<HostMessage, { kind: 'refs' }> | undefined;
  tellAgain(): void;
}

/** Creates it. The references do not wait for the rest, which is told with them once it is known. */
export function createRefsTeller(
  post: (message: HostMessage) => void,
): RefsTeller {
  let chosen: ChosenRefs | undefined;
  let remotes: readonly string[] = [];
  let distance: Distance | undefined;
  let goneUpstream: string | undefined;
  let told: Extract<HostMessage, { kind: 'refs' }> | undefined;
  const tell = () => {
    if (chosen === undefined) {
      return;
    }
    const { refs, missing } = chosen;
    const next = {
      ...{ kind: 'refs' as const, refs, missing, remotes },
      ...(distance && { distance }),
      ...(goneUpstream !== undefined && { goneUpstream }),
    };
    if (JSON.stringify(next) !== JSON.stringify(told)) {
      told = next;
      post(next);
    }
  };
  return {
    onRefs: (next) => {
      chosen = next;
      tell();
    },
    onRemotes: (next) => {
      remotes = next;
      tell();
    },
    onDistance: (next, gone) => {
      [distance, goneUpstream] = [next, gone];
      tell();
    },
    told: () => told,
    tellAgain: () => {
      told = undefined;
      tell();
    },
  };
}
