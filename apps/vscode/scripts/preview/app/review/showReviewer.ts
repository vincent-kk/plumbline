import * as vscode from 'vscode';
import {
  createReviewer,
  type Reviewer,
} from '#vscode/features/pull-request/host';
import { REVIEWER_VIEW } from '#vscode/features/pull-request/host/constants/views';
import { createAnswers, type Answers } from './createAnswers';
import type { ReviewCase } from './reviewCase';
import { leaveOutComments } from './leaveOutComments';

/** The reviewer of a scene, with what only a scene does. */
export interface ShownReviewer extends Reviewer, Pick<Answers, 'takeReview'> {}

const FIRST_LIST = { whose: 'requested', state: 'open' } as const;

/**
 * Shows the product's own reviewer over a made-up repository, after something was pressed in it. What git and GitHub
 * answer is all that is made up, so that a press does what it does in the product.
 * @param folder - Holds the script of the page and the icon font.
 */
export async function showReviewer(
  asked: ReviewCase,
  folder: vscode.Uri,
): Promise<ShownReviewer> {
  const { codeOnlyFrom, list, opened, previewed, pull, refreshed } = asked;
  const answers = createAnswers(asked, folder);
  const { deps, onFilesView, slowDown } = answers;
  const reviewer = createReviewer(deps);
  onFilesView(reviewer.filesViewChanged);
  await vscode.commands.executeCommand(`${REVIEWER_VIEW}.focus`, {
    preserveFocus: true,
  });
  const { hear } = reviewer;
  const presses = [
    () => hear({ kind: 'list', ...(list ?? FIRST_LIST) }),
    ...(previewed ? [() => hear({ kind: 'preview', number: previewed })] : []),
    ...(pull ? [() => hear({ kind: 'start', number: pull })] : []),
    ...(codeOnlyFrom === undefined
      ? []
      : [
          () => hear({ kind: 'open', of: '', path: codeOnlyFrom }),
          () => leaveOutComments(reviewer),
        ]),
    ...(opened === 'all' ? [reviewer.openAll] : []),
    ...(opened && opened !== 'all'
      ? [() => hear({ kind: 'open', of: '', path: opened.path })]
      : []),
  ];
  if (refreshed !== undefined) {
    presses.push(async () => {
      answers.refresh();
      await reviewer.refresh();
    });
  }
  const last = presses.pop();
  for (const press of presses) {
    await press();
  }
  // It may be the one that never ends.
  void last?.();
  slowDown();
  return Object.assign(reviewer, { takeReview: answers.takeReview });
}
