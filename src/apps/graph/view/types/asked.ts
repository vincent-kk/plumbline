import type { OperationName } from '@apps/graph/actions';
import type { PageInputs } from '@apps/graph/host';

/** Commits that become one, or one that stays by itself, the oldest first. */
export interface AskedGroup {
  readonly commits: readonly string[];
  readonly message?: string;
}

/** The new order of the last commits. */
export interface AskedOrder {
  readonly groups: readonly AskedGroup[];
  /** Those that lie between joined ones now and will lie above them. */
  readonly between: readonly string[];
}

type ById<Input> = Input extends { readonly row: number }
  ? Omit<Input, 'row'> & { readonly commit: string }
  : Input extends { readonly groups: unknown }
    ? AskedOrder
    : Input;

/**
 * What each operation is asked with on the page: a commit by its id. A row is another commit as soon as
 * the graph is read again, so it is only found when the message is sent.
 */
export type AskedInputs = {
  readonly [N in OperationName]: ById<PageInputs[N]>;
};
