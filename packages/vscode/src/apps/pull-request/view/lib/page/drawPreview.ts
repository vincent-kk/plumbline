import { element, icon, lineCounts } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { PageParts } from '../../types/reviewing';
import { counted } from '../words/counted';
import type { Previewed } from '../model/createPageModel';
import { drawStates } from './drawStates';
import { drawTold } from './drawTold';
import { scrollingText } from './scrollingText';

/** Draws what the pull request beside the list is about, and the button that goes on to its files. */
export function drawPreview(
  { about, number, told }: Previewed,
  { say }: PageParts,
): HTMLElement {
  if (about === undefined) {
    return element(
      'section',
      { class: 'preview' },
      told
        ? drawTold(told, say)
        : element(
            'p',
            { class: 'across quiet', role: 'status' },
            icon('loading'),
            `${TEXTS.reading} #${number}`,
          ),
    );
  }
  const start = element(
    'button',
    {
      class: 'act ready wide',
      onPress: () => say({ kind: 'start', number }),
    },
    about.unsent > 0 ? TEXTS.goOn : TEXTS.start,
  );
  start.dataset.key = 'start';
  return element(
    'section',
    { class: 'preview' },
    element(
      'h1',
      {},
      about.title,
      element('span', { class: 'quiet' }, ` #${number}`),
    ),
    element(
      'p',
      { class: 'quiet' },
      [about.author, `${about.branch} → ${about.base}`]
        .filter(Boolean)
        .join(' · '),
    ),
    element('p', { class: 'states' }, ...drawStates(about)),
    element(
      'p',
      { class: 'states' },
      counted(about.files, TEXTS.counted.file),
      lineCounts(about.additions, about.deletions),
      element(
        'span',
        { class: 'quiet' },
        counted(about.commits, TEXTS.counted.commit),
      ),
    ),
    scrollingText(about, 'rest', say),
    start,
  );
}
