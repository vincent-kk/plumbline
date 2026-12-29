import type {
  Answer,
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { Sha } from '@plumbline/core/tools/git';
import type { HostAnswer } from '../../types/hostMessage';

/** Which branches their remotes have no more, by their whole names here, with the commits where those led then. */
export type GoneBranches = Map<string, Sha>;

/** What the end of a run can tell of a branch on a remote, whichever operation it was. */
type AnyDone = Operations['fetch']['done'] & {
  readonly removed?: Sha;
  readonly removedOnRemote?: Sha;
};

/** Whether a pull got as far as joining, for which the branch has to have come from its remote. */
const hasJoined = (answer: Answer | HostAnswer): boolean =>
  answer.kind === 'refused'
    ? answer.reason === 'way-not-chosen'
    : (answer.kind === 'failed' || answer.kind === 'stopped') &&
      answer.finished.includes('remote');

/**
 * Remembers what the end of a run told of the branch that the present one follows. The reading that the run set off asks for
 * it last, when git has answered some questions, so it is known by then and nothing has to be read again.
 * @param known - Gets it, or loses what holds no longer.
 * @param run - What it was asked with, and its facts: those of a pull name the branch that it is from, and those of a deletion the one that went along.
 */
export function learnGone<N extends OperationName>(
  known: GoneBranches,
  answer: HostAnswer<N>,
  { facts, input }: Pick<Operations[N], 'facts' | 'input'>,
): void {
  const done: AnyDone = answer.kind === 'done' ? answer.done : {};
  const { gone, removed, removedOnRemote, stillThere } = done;
  const removedName =
    removed !== undefined && 'remoteBranch' in input
      ? input.remoteBranch
      : undefined;
  const removedAlong =
    removedOnRemote !== undefined && 'upstream' in facts
      ? facts.upstream?.ref
      : undefined;
  const pulled =
    'from' in facts && (answer.kind === 'done' || hasJoined(answer))
      ? facts.from.ref
      : undefined;
  // A name that is removed can be made again, and is of another branch then.
  for (const ref of [stillThere, pulled, removedName, removedAlong]) {
    if (ref !== undefined) {
      known.delete(ref);
    }
  }
  if (gone?.commit !== undefined) {
    known.set(gone.ref, gone.commit);
  }
}
