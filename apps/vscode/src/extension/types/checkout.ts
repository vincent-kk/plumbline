import type { createGraphActions } from '@plumbline/core/features/graph/actions';
import type { createReviewer } from '#vscode/features/pull-request';
import type { GitRunner, GitWriter } from '@plumbline/core/tools/git';
import type { ChangeGate } from '@plumbline/core/tools/repo';

/** What the reviewer needs to check something out. */
export type Checkout = Parameters<typeof createReviewer>[0]['checkout'];
/** What became of a press on its button, or of one step of that. */
export type CheckoutEnd = Awaited<ReturnType<Checkout['go']>>;
/** What is to be checked out: a pull request, or the place before it. */
export type CheckoutTarget = Parameters<Checkout['go']>[1];

/** The operations of the graph. */
export type GraphActions = ReturnType<typeof createGraphActions>;
/** How one of these operations ended. */
export type GraphAnswer = Awaited<ReturnType<GraphActions['run']>['answer']>;

/** What a press stands on. */
export interface CheckoutDeps {
  readonly runner: GitRunner;
  /** The one that `actions` have, so that no two of its calls change a repository at once. */
  readonly writer: GitWriter;
  readonly gate: ChangeGate;
  readonly actions: GraphActions;
}
