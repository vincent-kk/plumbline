import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { Confirmation } from '../../types/confirmation';

/** Those that nobody is asked about (card `gv-8`), as long as there is nothing to choose. */
const UNASKED: readonly OperationName[] = [
  'fetch',
  'switch-branch',
  'undo-rewrite',
  // The note with the button for it has said all that a question could.
  'forget-remote-branch',
];

/** Tells for each button of the bar whether its question has something to say or to choose; one that is not here is always asked about. */
const ASKED_FROM_BAR: {
  readonly [N in OperationName]?: (
    facts: Operations[N]['facts'],
    isGoneThere: boolean,
  ) => boolean;
} = {
  // The way of a pull is a choice that is needed, which is asked for from everywhere.
  pull: () => false,
  // git would not go there by itself, the branch would be new there, or it could go there by force alone.
  'push-branch': ({ behind, isGitsPlace, to }, isGoneThere) =>
    !isGitsPlace || behind > 0 || to.commit === undefined || isGoneThere,
};

/**
 * Tells whether an operation is done without a question: one of the few that need none, one whose
 * name was just asked for, or one of a button in the bar that leaves nothing to choose.
 */
export function isPlain<N extends OperationName>(
  operation: N,
  { options, ways }: Confirmation,
  {
    facts,
    isFromBar,
    isGoneThere = false,
    wasNamed,
  }: {
    readonly facts: Operations[N]['facts'];
    /** The remote has the branch no more that a push goes to. */
    readonly isGoneThere?: boolean;
    readonly isFromBar: boolean;
    readonly wasNamed: boolean;
  },
): boolean {
  const isUnasked =
    wasNamed ||
    (UNASKED.includes(operation) &&
      options.length === 0 &&
      ways === undefined) ||
    (isFromBar && ASKED_FROM_BAR[operation]?.(facts, isGoneThere) === false);
  return isUnasked && !options.some(({ isNeeded }) => isNeeded);
}
