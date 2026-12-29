import type {
  CheckoutEnd,
  GraphAnswer,
} from '#vscode/extension/types/checkout';
import { CANCELLED } from './cancelled';

type GraphReason = Extract<GraphAnswer, { kind: 'refused' }>['reason'];
type Reason = NonNullable<Extract<CheckoutEnd, { kind: 'refused' }>['reason']>;

/**
 * The reasons of the graph for which the reviewer has words, by the same names. One that is called otherwise in either of
 * them does not compile, which it would if they were spread into the table. Of any other only that nothing was done is told.
 */
const REASONS: { readonly [K in GraphReason]?: K & Reason } = {
  busy: 'busy',
  changed: 'changed',
  'invalid-name': 'invalid-name',
  'name-taken': 'name-taken',
  'no-remote': 'no-remote',
  'not-found': 'not-found',
  'operation-in-progress': 'operation-in-progress',
};

/** Turns the end of an operation of the graph into that of a step of the button for the branch. */
export function endOf(answer: GraphAnswer): CheckoutEnd {
  switch (answer.kind) {
    case 'done': {
      const { text } = answer;
      return { kind: 'done', ...(text !== undefined && { said: text }) };
    }
    case 'refused': {
      if (answer.reason === 'nothing-to-do') {
        // It is checked out already.
        return { kind: 'done' };
      }
      const reason = REASONS[answer.reason];
      return { kind: 'refused', ...(reason && { reason }) };
    }
    case 'cancelled':
      return CANCELLED;
    case 'needs-input':
      if (answer.why !== 'setting') {
        const isSignIn = answer.why === 'sign-in';
        const kind = isSignIn ? 'git-sign-in' : 'git-host-key';
        return { kind: 'not-fetched', failure: { kind } };
      }
  }
  return { kind: 'failed', text: answer.text };
}
