import { element, icon } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { Reviewing } from '../../types/reviewing';
import type { FilterShown } from '../../types/told';
import { chipName } from '../words/chipName';

/** What a chip shows: a filter of the settings, or that viewed files are hidden. */
interface Chip {
  readonly key: string;
  readonly name: string;
  readonly title: string;
  readonly isOn: boolean;
  readonly hidden?: number;
  readonly look?: Parameters<typeof icon>[0];
  readonly onPress: () => void;
}

const drawChip = ({ hidden, isOn, key, look, name, onPress, title }: Chip) => {
  const made = element(
    'button',
    { class: 'chip', title, onPress },
    ...(look ? [icon(look)] : []),
    name,
    ...(isOn && hidden !== undefined
      ? [element('span', { class: 'number' }, String(hidden))]
      : []),
  );
  made.dataset.key = `hide ${key}`;
  made.setAttribute('aria-pressed', String(isOn));
  return made;
};
const lookOf = ({ isApplying, isOn, told }: FilterShown) =>
  isApplying ? 'loading' : told ? 'warning' : isOn ? 'eye-closed' : undefined;

/** Draws what can hide files: the filters of the settings, and whether they were viewed. */
export function drawFilterBar(
  filters: readonly FilterShown[],
  { model, redraw, say }: Reviewing,
): HTMLElement {
  const viewed = (model.files?.files ?? []).filter(model.isRead).length;
  const isOn = model.hidesViewed;
  const change = (is: boolean, what: string) =>
    is ? `${TEXTS.show} ${what} ${TEXTS.again}` : `${TEXTS.hide} ${what}`;
  return element(
    'div',
    { class: 'filters', role: 'toolbar', label: TEXTS.hideLabel },
    element('span', { class: 'quiet' }, TEXTS.hide),
    ...filters.map((filter) => {
      const look = lookOf(filter);
      const name = chipName(filter.name);
      const title = change(filter.isOn, name.toLowerCase());
      return drawChip({
        ...{ ...filter, key: filter.name, name },
        title: [title, ...(filter.told ? [filter.told] : [])].join('. '),
        ...(look && { look }),
        onPress: () =>
          say({ kind: 'hide', name: filter.name, isOn: !filter.isOn }),
      });
    }),
    ...(model.hasBoxes
      ? [
          drawChip({
            ...{ key: 'viewed', name: TEXTS.viewed, isOn, hidden: viewed },
            title: change(isOn, TEXTS.viewedFiles),
            ...(isOn && { look: 'eye-closed' }),
            onPress: () => {
              model.hidesViewed = !isOn;
              redraw();
            },
          }),
        ]
      : []),
  );
}
