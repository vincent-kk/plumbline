import { element } from '#vscode/tools/page-kit/elements';
import { TEXTS } from '../../constants/texts';
import type { Reviewing } from '../../types/reviewing';
import type { Draft } from '../../types/told';
import { whatWaits } from '../words/whatWaits';

const EMPTY: Draft = { turn: 0, verdict: 'comment', message: '' };

/** Draws what was not sent yet. */
export function drawWaits({ model }: Pick<Reviewing, 'model'>): HTMLElement {
  const parts = whatWaits(model.draft ?? EMPTY, model.unsent);
  return element(
    'span',
    { class: 'waits grow', title: TEXTS.waitsTitle },
    ...(parts.length > 0
      ? [
          element('strong', {}, model.isSending ? TEXTS.sending : TEXTS.waits),
          element('span', { class: 'cut' }, parts.join(' · ')),
        ]
      : [element('span', { class: 'quiet' }, TEXTS.nothingWaits)]),
  );
}
