import {
  type WriteCall,
  type WriteEnd,
  type WriteOne,
  writeStepOf,
} from '@plumbline/tools/git';
import type { Running, RunningStep } from '../../types/graphActions';
import type { StepName } from '../../types/stepName';

/** What a run does while its caller can watch and stop it. */
export interface RunControl {
  readonly controls: Omit<Running, 'answer'>;
  /** Ends reads, and whatever is not a local step. */
  readonly cancelled: AbortSignal;
  /** Runs a call as the present step. */
  perform(write: WriteOne, name: StepName, call: WriteCall): Promise<WriteEnd>;
}

/** Creates the part of a run that its caller holds. */
export function createRunning(): RunControl {
  const cancel = new AbortController();
  const force = new AbortController();
  const listeners = new Set<(step: RunningStep) => void>();
  let present: RunningStep | undefined;
  return {
    cancelled: cancel.signal,
    perform: async (write, name, call) => {
      const step = { name, kind: writeStepOf(call) };
      present = step;
      listeners.forEach((listener) => {
        try {
          listener(step);
        } catch {
          // A view that fails must not keep the step from running.
        }
      });
      const stops = { cancel: cancel.signal, force: force.signal };
      return write(call, stops).finally(() => (present = undefined));
    },
    controls: {
      step: () => present,
      onStep: (listener) => {
        listeners.add(listener);
        return { dispose: () => listeners.delete(listener) };
      },
      cancel: () => {
        const isHeard = present?.kind !== 'local';
        if (isHeard) {
          cancel.abort();
        }
        return isHeard;
      },
      forceStop: (step) => {
        const isHeard = present?.kind === 'local' && present.name === step;
        if (isHeard) {
          force.abort();
        }
        return isHeard;
      },
    },
  };
}
