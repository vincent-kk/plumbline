import type { RequestStop } from '../../types/requestStop';

/**
 * Reads what ends a request.
 * @returns `always`, the signals that end it at any time; `before`, those that end it until it
 *   leaves; and `left`, the one that tells that nobody waits for a request on its way.
 */
export function stopSignals(stop: RequestStop | undefined): {
  readonly always: readonly AbortSignal[];
  readonly before: readonly AbortSignal[];
  readonly left?: AbortSignal;
} {
  if (stop === undefined) {
    return { always: [], before: [] };
  }
  if ('unsent' in stop) {
    const { signal, unsent } = stop;
    return { always: [signal], before: [signal, unsent], left: unsent };
  }
  return { always: [stop], before: [stop] };
}
