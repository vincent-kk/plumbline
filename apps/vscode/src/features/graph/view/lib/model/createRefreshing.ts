import type { GraphState } from '#vscode/features/graph/host';
import { ANSWER_MS, type Turning } from '#vscode/tools/page-kit';

/** The time of the page. */
export interface PageTime {
  /** Gives milliseconds, from whenever. */
  readonly now: () => number;
  /** @returns What calls it off. */
  readonly later: (what: () => void, ms: number) => () => void;
}

/** Knows how long the icon of `Refresh` turns: for a press of the user, and not when the graph is read by itself. */
export interface Refreshing {
  /** @param request - The number of the message that asked for it. */
  press(request: number): void;
  /** The host has heard a message. What it tells of the reading from then on is about this press. */
  hear(request: number): void;
  /** A message was refused. */
  drop(request: number): void;
  /** The host told how far the graph is read. */
  read(reading: GraphState['reading']): void;
  /** Another answer took the place of the reading, as when a repository was opened. */
  end(): void;
}

/**
 * Creates it. Reading often takes less than a blink, and a press without a sign is taken for one that did nothing, so the
 * icon turns round once at least.
 */
export function createRefreshing(
  show: (state?: Turning) => void,
  { later, now }: PageTime,
): Refreshing {
  let asked: { readonly request: number; isHeard: boolean } | undefined;
  /** When the icon began to turn; nothing while it does not. */
  let since: number | undefined;
  let callOff = () => {};
  const end = (state?: Turning) => {
    callOff();
    asked = undefined;
    const left = (since ?? 0) + ANSWER_MS.round - now();
    callOff = later(
      () => {
        since = undefined;
        show(state);
      },
      Math.max(left, 0),
    );
  };
  return {
    press: (request) => {
      callOff();
      asked = { request, isHeard: false };
      if (since === undefined) {
        since = now();
        show('running');
      }
    },
    hear: (request) => {
      if (asked?.request === request) {
        asked.isHeard = true;
      }
    },
    drop: (request) => {
      if (asked?.request === request) {
        end();
      }
    },
    read: (reading) => {
      if (asked?.isHeard && reading !== 'reading') {
        end(reading === 'whole' ? 'done' : undefined);
      }
    },
    end: () => {
      if (since !== undefined) {
        end();
      }
    },
  };
}
