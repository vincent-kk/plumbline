import type { BLAME_PRIORITY } from '#vscode/features/blame/constants/blamePriority';

/**
 * Priority of blame work: 0 the active editor's document, 1 a visible one, 2 a hidden
 * one, 3 background work, which is never cancelled as piled up (card `bl-13`).
 */
export type BlamePriority =
  (typeof BLAME_PRIORITY)[keyof typeof BLAME_PRIORITY];

/** One unit of blame work the scheduler holds, waiting or running. */
export interface ScheduledEntry {
  readonly key: string;
  priority: BlamePriority;
  /** Arrival order; lower arrived earlier. */
  readonly seq: number;
  /** Counter value when the key last became priority 2; lower was hidden longer. */
  hiddenSince: number;
  running: boolean;
  readonly controller: AbortController;
  /** Calls the work with the entry's signal. */
  start(): void;
  /** Resolves the caller's promise `undefined`. */
  drop(): void;
}
