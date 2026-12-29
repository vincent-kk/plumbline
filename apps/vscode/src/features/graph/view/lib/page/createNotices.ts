import { BAR_WORDS } from '../../constants/barWords';
import type { IconName } from '#vscode/tools/page-kit';
import type { Standing, StandingAct } from '../../types/standing';
import { element, icon } from '#vscode/tools/page-kit/elements';
import { keepFocus } from './keepFocus';

/** The lines between the bar and the graph, about what is so for now. */
export interface Notices {
  readonly root: HTMLElement;
  /** Shows them; a line that stays the same is not made again. */
  stand(all: readonly Standing[]): void;
  /** Takes everything away, as for another repository. */
  clear(): void;
}

const ICONS: Readonly<Record<Standing['tone'], IconName>> = {
  done: 'info',
  attention: 'warning',
  failed: 'error',
};
const ACTS: Readonly<Record<StandingAct, string>> = {
  resolve: BAR_WORDS.resolve,
  continue: BAR_WORDS.continue,
  abort: BAR_WORDS.abort,
  optimize: BAR_WORDS.optimize,
};

/**
 * Creates the place that tells what git is in the middle of and what could not be read.
 * @param onLeave - Takes the focus when what had it is gone.
 */
export function createNotices(
  onAct: (act: StandingAct) => void,
  onLeave: () => void,
): Notices {
  const root = element('div', { class: 'notices' });
  let shown = new Map<string, HTMLElement>();
  const change = (work: () => void) => keepFocus(root, work, onLeave);
  const draw = ({ acts, canClose, text, tone }: Standing) => {
    const close = element(
      'button',
      {
        ...{ title: BAR_WORDS.close, label: BAR_WORDS.close },
        // Put away, it stays so until it says something else.
        onPress: () => change(() => (made.hidden = true)),
      },
      icon('close'),
    );
    const made: HTMLElement = element(
      'div',
      { class: `notice ${tone}` },
      icon(ICONS[tone]),
      element('span', { class: 'text' }, text),
      ...acts.map((act) =>
        element(
          'button',
          { class: 'act', onPress: () => onAct(act) },
          ACTS[act],
        ),
      ),
      ...(canClose ? [close] : []),
    );
    return made;
  };
  return {
    root,
    stand: (all) => {
      const next = new Map(
        all.map((one) => [one.text, shown.get(one.text) ?? draw(one)]),
      );
      const isSame =
        next.size === shown.size &&
        [...next.keys()].every((key) => shown.has(key));
      if (!isSame) {
        change(() => root.replaceChildren(...next.values()));
      }
      shown = next;
    },
    clear: () =>
      change(() => {
        shown = new Map();
        root.replaceChildren();
      }),
  };
}
