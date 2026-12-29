import { element, icon } from '#vscode/tools/page-kit/elements';
import { ARRIVAL_MS } from '../../constants/arrival';
import type { Reviewing } from '../../types/reviewing';
import { branchLine } from '../words/branchLine';
import { drawLineButton } from './branchLine/drawLineButton';
import { drawNameLabel } from './drawNameLabel';
import { drawTold } from './drawTold';

/**
 * Draws the line for the branch: where git goes, then where the user is, with the way back, and what a press did not do. It
 * stands in one place, right below the icon that was pressed, so that it is seen as what came of the press.
 */
export function drawBranchLine({
  model: { branch },
  msSinceArrival,
  pull,
  say,
}: Reviewing): readonly HTMLElement[] {
  const line = branch && branchLine(branch);
  if (branch === undefined || (line === undefined && !branch.told)) {
    return [];
  }
  const made = element('div', { class: 'branch' });
  if (line !== undefined) {
    const { button, isBusy, label, words } = line;
    const place = element(
      'span',
      { class: 'place', title: label.name },
      ...(isBusy ? [icon('loading')] : []),
      element('span', { class: 'what' }, words),
      drawNameLabel(label, !isBusy),
    );
    const row = element(
      'div',
      { class: isBusy ? 'across busy' : 'across' },
      place,
    );
    if (button !== undefined) {
      const { number } = pull.about;
      const { act } = button;
      row.append(
        drawLineButton(button, () => say({ kind: 'branch', number, act })),
      );
    }
    made.append(row);
  }
  if (branch.told) {
    made.append(drawTold(branch.told, say));
  }
  const elapsed = msSinceArrival();
  if (elapsed < ARRIVAL_MS) {
    made.classList.add('arrived');
    // The page is drawn anew at any moment, and the light goes on from where it was.
    made.style.animationDelay = `-${elapsed}ms`;
  }
  return [made];
}
