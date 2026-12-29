import { element, icon } from '#vscode/tools/page-kit/elements';
import { PULL_TEXT } from '#vscode/tools/pull-words';
import { TEXTS } from '../../constants/texts';
import type { Reviewing } from '../../types/reviewing';
import { drawBranchLine } from './drawBranchLine';
import { drawStates } from './drawStates';
import { drawSwitchButton } from './drawSwitchButton';
import { drawTold } from './drawTold';
import { partSash } from './partSash';
import { scrollingText } from './scrollingText';
import { sectionHead } from './sectionHead';

/** Draws the head, which stays in its place: the way back, the branch, the title, and what is known of the pull request. */
export function drawHead(reviewing: Reviewing): HTMLElement {
  const { pull, say } = reviewing;
  const { about, isRenewing, told } = pull;
  const branches = `${about.branch} → ${about.base}`;
  const back = element(
    'button',
    { class: 'plain back', onPress: () => say({ kind: 'back' }) },
    icon('arrow-left'),
    TEXTS.back,
  );
  back.dataset.key = 'back';
  const website = element(
    'button',
    {
      ...{ class: 'plain', title: TEXTS.website, label: TEXTS.website },
      onPress: () => say({ kind: 'website' }),
    },
    icon(PULL_TEXT.open.icon),
  );
  website.dataset.key = 'website';
  return element(
    'header',
    { class: isRenewing ? 'renewing' : '' },
    element(
      'div',
      { class: 'across' },
      back,
      element(
        'span',
        { class: 'end' },
        ...drawSwitchButton(reviewing),
        website,
      ),
    ),
    ...drawBranchLine(reviewing),
    element(
      'h1',
      {},
      about.title,
      element('span', { class: 'quiet' }, ` #${about.number}`),
    ),
    element(
      'p',
      { class: 'quiet cut', title: branches },
      [about.author, branches].filter(Boolean).join(' · '),
    ),
    element('p', { class: 'states' }, ...drawStates(about)),
    ...told.map((one) => drawTold(one, say)),
  );
}

/** Draws what the author wrote, which scrolls in its own place. */
export function drawBody(reviewing: Reviewing): readonly HTMLElement[] {
  const { pull, redraw, say, shape } = reviewing;
  const head = sectionHead(TEXTS.description, shape.isBodyFolded, () => {
    shape.isBodyFolded = !shape.isBodyFolded;
    redraw();
  });
  return [
    head,
    ...(shape.isBodyFolded
      ? []
      : [
          scrollingText(pull.about, 'part', say),
          ...partSash('description', reviewing),
        ]),
  ];
}
