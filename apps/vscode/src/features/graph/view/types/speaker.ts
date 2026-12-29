import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { PageChoices, PageMessage } from '#vscode/features/graph/host';

type Without<T> = T extends unknown ? Omit<T, 'token' | 'request'> : never;
/** What the page says besides the first word and what an operation needs. */
type Sayable = Without<
  Exclude<PageMessage, { readonly kind: 'ready' | 'preview' | 'run' }>
>;

/** Says everything to the host. Each function gives the number that an answer repeats. */
export interface Speaker {
  /** Takes the token of the repository that was opened. */
  open(token: string): void;
  /** Whether the user pressed for this message; forgets it. The page says some by itself. */
  wasPressed(request: number): boolean;
  say(message: Sayable): number;
  preview<N extends OperationName>(
    operation: N,
    /** With the rows of that graph. */
    input: object,
    graph: number,
  ): number;
  run<N extends OperationName>(
    operation: N,
    preview: number,
    choice: PageChoices[N],
  ): number;
}
