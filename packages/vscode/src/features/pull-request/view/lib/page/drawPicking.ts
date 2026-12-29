import { element, icon } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { PageParts } from '../../types/reviewing';
import type { ListShown } from '../../types/told';
import { drawListHead } from './drawListHead';
import { drawPreview } from './drawPreview';
import { drawPullRow } from './drawPullRow';
import { drawSash } from './drawSash';
import { drawTold } from './drawTold';

/** The heights that stay: a few lines of the preview, and one row of the list. */
const LEAST_PREVIEW = 200;
const LEAST_LIST = 60;

const emptyText = ({ isLoading, told, whose }: ListShown) =>
  whose === undefined || isLoading || told ? undefined : TEXTS.noneFound;

/**
 * Draws the first step: what chooses the list, the list, and what the pressed pull request is about.
 * @param onPull - Hears a press on a pull request, and when the user made it: a page that is busy hears it later.
 */
export function drawPicking(
  list: ListShown,
  parts: PageParts,
  onPull: (number: number, at: DOMHighResTimeStamp) => void,
): readonly HTMLElement[] {
  const { model, now, say, size } = parts;
  const { previewed } = model;
  const empty = list.rows.length === 0 ? emptyText(list) : undefined;
  const more = element(
    'button',
    { class: 'link more', onPress: () => say({ kind: 'more' }) },
    TEXTS.more,
  );
  more.dataset.key = 'more';
  return [
    drawListHead(list, parts),
    element(
      'div',
      { class: 'scroll list', role: 'group', label: TEXTS.pullRequests },
      ...(list.told ? [drawTold(list.told, say)] : []),
      ...list.rows.map((pull) =>
        drawPullRow(pull, {
          isPicked: pull.number === previewed?.number,
          ...{ marks: list.marks, nowSeconds: now() },
          onPress: ({ timeStamp }) => onPull(pull.number, timeStamp),
        }),
      ),
      ...(list.isLoading
        ? [
            element(
              'p',
              { class: 'empty across quiet', role: 'status' },
              icon('loading'),
              `${TEXTS.reading}…`,
            ),
          ]
        : []),
      ...(empty ? [element('p', { class: 'empty quiet' }, empty)] : []),
      ...(list.hasMore && !list.isLoading ? [more] : []),
    ),
    ...(previewed
      ? [
          drawSash({
            ...{ label: TEXTS.heights.preview, sizes: 'below' },
            least: LEAST_PREVIEW,
            keep: (height) => size('preview', height),
            // A list that is shorter than its room leaves the rest to the preview.
            most: (preview) => {
              const above = document.querySelector('.list')?.clientHeight ?? 0;
              return preview.clientHeight + above - LEAST_LIST;
            },
          }),
          drawPreview(previewed, parts),
        ]
      : list.rows.length > 0
        ? [element('p', { class: 'hint empty quiet' }, TEXTS.pressOne)]
        : []),
  ];
}
