import { BAR_WORDS } from '../../constants/barWords';
import { element, icon } from '#vscode/tools/page-kit/elements';
import { keepFocus } from './keepFocus';

/** A run that goes on. */
export interface RunningNow {
  readonly text: string;
  /** Missing while it cannot be ended. */
  readonly onCancel?: () => void;
  /** Missing while there is nothing to stop by force. */
  readonly onStop?: () => void;
}

/** What runs, over the names of the columns. */
export interface RunLine {
  readonly root: HTMLElement;
  /** Shows a run by its number, or that it has ended; those of other runs stay. */
  running(run: number, now?: RunningNow): void;
  /** Takes everything away, as for another repository. */
  clear(): void;
}

const button = (label: string, onPress: () => void) =>
  element('button', { class: 'act', onPress }, label);
const drawRun = ({ onCancel, onStop, text }: RunningNow) =>
  element(
    'span',
    { class: 'run' },
    icon('loading'),
    element('span', { class: 'text' }, text),
    ...(onCancel ? [button(BAR_WORDS.cancel, onCancel)] : []),
    ...(onStop ? [button(BAR_WORDS.stop, onStop)] : []),
  );

/**
 * Creates the line, hidden while nothing runs.
 * @param onLeave - Takes the focus when what had it is gone.
 */
export function createRunLine(onLeave: () => void): RunLine {
  const root = element('div', { class: 'over runs', role: 'status' });
  const runs = new Map<number, RunningNow>();
  const draw = () =>
    keepFocus(
      root,
      () => {
        root.hidden = runs.size === 0;
        root.replaceChildren(...[...runs.values()].map(drawRun));
      },
      onLeave,
    );
  draw();
  return {
    root,
    running: (id, run) => {
      if (run === undefined) {
        runs.delete(id);
      } else {
        runs.set(id, run);
      }
      draw();
    },
    clear: () => {
      runs.clear();
      draw();
    },
  };
}
