import { element, icon } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { Reviewing } from '../../types/reviewing';
import { counted } from '../words/counted';
import { shortId } from '#vscode/tools/commit-facts';
import type { FillList } from './createRowsInSight';
import { drawFiles } from './drawFiles';
import { drawFilterBar } from './drawFilterBar';
import { drawTold } from './drawTold';
import { pickCommit } from './pickCommit';
import { sectionHead } from './sectionHead';

/** Draws the button that shows files as a list or as a tree, with the words and the icons of Source Control. */
const drawViewButton = ({ model, say }: Reviewing) => {
  const { isList } = model.view;
  const title = isList ? TEXTS.viewAsTree : TEXTS.viewAsList;
  const made = element(
    'button',
    {
      ...{ class: 'plain', title, label: title },
      onPress: () => say({ kind: 'viewMode', isList: !isList }),
    },
    icon(isList ? 'list-flat' : 'list-tree'),
  );
  made.dataset.key = 'view';
  return made;
};

/** Draws the ways to the commit beside the picked one, for somebody who reads them one after the other. */
const drawSteps = (reviewing: Reviewing) => {
  const { model, pull } = reviewing;
  const ids = ['', ...pull.commits.map(({ id }) => id).toReversed()];
  const at = ids.indexOf(model.of);
  const steps = [
    [-1, 'arrow-up', TEXTS.newer],
    [1, 'arrow-down', TEXTS.older],
  ] as const;
  return element(
    'span',
    { class: 'steps' },
    drawViewButton(reviewing),
    ...steps.map(([by, name, title]) => {
      const to = ids[at + by];
      const made = element(
        'button',
        {
          ...{ class: 'plain', title, label: title },
          onPress: () => pickCommit(to ?? '', reviewing),
        },
        icon(name),
      );
      made.disabled = to === undefined;
      made.dataset.key = name;
      return made;
    }),
  );
};

/** Draws the files of what is picked: how many were viewed, what is hidden, and the files. */
export function drawChanges(
  reviewing: Reviewing,
  fill: FillList,
): readonly HTMLElement[] {
  const { model, pull, redraw, say, shape } = reviewing;
  const { files: told, hasBoxes, of } = model;
  const picked = pull.commits.find(({ id }) => id === of);
  const all = told?.files ?? [];
  /** With a failure there are none because they are not known, and not because nothing changed. */
  const isKnown = told !== undefined && (all.length > 0 || !told.told);
  const total = isKnown || picked ? all.length : pull.about.files;
  const read = all.filter(model.isRead).length;
  const hidden = all.length - model.shown().length;
  const progress = element('div', { class: 'progress' });
  progress.style.setProperty(
    '--part',
    `${total === 0 ? 0 : (100 * read) / total}%`,
  );
  const showAll = element(
    'button',
    {
      class: 'link',
      onPress: () => {
        model.hidesViewed = false;
        told?.filters
          .filter(({ isOn }) => isOn)
          .forEach(({ name }) => say({ kind: 'hide', name, isOn: false }));
        redraw();
      },
    },
    TEXTS.showAll,
  );
  showAll.dataset.key = 'show all';
  const head = sectionHead(
    TEXTS.changes,
    shape.isChangesFolded,
    () => {
      shape.isChangesFolded = !shape.isChangesFolded;
      redraw();
    },
    element(
      'span',
      { class: 'about cut' },
      `· ${picked ? shortId(picked.id) : TEXTS.all}`,
    ),
    element(
      'span',
      { class: 'end' },
      ...(hasBoxes
        ? [`${read} / ${total}`]
        : told || !picked
          ? [counted(total, TEXTS.counted.file)]
          : []),
    ),
    ...(hasBoxes
      ? [element('span', { class: 'about cut' }, TEXTS.areViewed)]
      : []),
  );
  const about =
    picked &&
    element(
      'p',
      {
        class: 'of quiet cut',
        title: `${picked.title} · ${picked.author}`,
      },
      picked.title,
    );
  const top = element(
    'div',
    { class: 'changes' },
    element('div', { class: 'across' }, head, drawSteps(reviewing)),
    ...(about ? [about] : hasBoxes ? [progress] : []),
    ...(shape.isChangesFolded || !isKnown
      ? []
      : [drawFilterBar(told.filters, reviewing)]),
  );
  if (shape.isChangesFolded) {
    return [top];
  }
  const files = element(
    'div',
    { class: 'files' },
    ...(told?.told ? [drawTold(told.told, say)] : []),
    ...(told
      ? [drawFiles(reviewing, fill)]
      : [
          element(
            'p',
            { class: 'empty across quiet', role: 'status' },
            icon('loading'),
            `${TEXTS.reading}…`,
          ),
        ]),
    ...(hidden === 0
      ? []
      : [
          element(
            'p',
            { class: 'hidden quiet' },
            `${counted(hidden, TEXTS.counted.file)} ${TEXTS.areHidden}`,
            showAll,
          ),
        ]),
  );
  files.dataset.key = `files of ${of || 'all'}`;
  return [top, files];
}
