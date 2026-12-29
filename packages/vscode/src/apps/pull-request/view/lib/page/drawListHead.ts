import { element, icon } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { PageParts } from '../../types/reviewing';
import type { ListShown, Whose } from '../../types/told';

const WHOSE = ['requested', 'mine', 'all'] as const;
const STATES = ['open', 'merged', 'closed'] as const;

/** Draws what chooses a list: the repository, the state of its pull requests, and whose they are. */
export function drawListHead(
  { counts, isLoading, repository, state, whose }: ListShown,
  { model, redraw, say }: PageParts,
): HTMLElement {
  const ask = (next: { whose?: Whose; state?: ListShown['state'] }) => {
    model.preview(undefined);
    say({ ...{ kind: 'list', whose: whose ?? 'requested', state }, ...next });
    redraw();
  };
  const isLookedFor = isLoading || whose === undefined;
  const states = element('select', { label: TEXTS.stateLabel });
  states.append(
    ...STATES.map((one) => {
      const made = element('option', {}, TEXTS.states[one]);
      made.value = one;
      made.selected = one === state;
      return made;
    }),
  );
  states.dataset.key = 'state';
  states.addEventListener('change', () =>
    ask({ state: STATES.find((one) => one === states.value) ?? 'open' }),
  );
  const where = element(
    'button',
    {
      class: 'plain where',
      title: TEXTS.chooseRepository,
      onPress: () => say({ kind: 'repository' }),
    },
    icon('repo'),
    element(
      'strong',
      { class: 'cut' },
      repository ?? (isLookedFor ? '' : TEXTS.noRepository),
    ),
    icon('chevron-down'),
  );
  where.dataset.key = 'repository';
  return element(
    'header',
    {},
    element('div', { class: 'across' }, where, states),
    element(
      'div',
      { class: 'segments', role: 'radiogroup', label: TEXTS.whoseLabel },
      ...WHOSE.map((one) => {
        const made = element(
          'button',
          { role: 'radio', onPress: () => ask({ whose: one }) },
          TEXTS.whose[one],
          ...(counts
            ? [element('span', { class: 'number' }, String(counts[one]))]
            : []),
        );
        made.dataset.key = one;
        made.setAttribute('aria-checked', String(one === whose));
        return made;
      }),
    ),
  );
}
