import * as vscode from 'vscode';
import { REVIEW_TEXT } from '../../constants/presentation';
import { ARRIVED_MS } from '../../constants/sending';
import type { SendEnd } from '../../types/toPage';

/**
 * Says for a moment in the status bar that something of a pull request arrived, for a user who looks at something else. It
 * says nothing when nothing did, as with marks alone for a commit that is not the newest any more.
 */
export function tellArrival(
  number: number,
  { marks, review }: Pick<SendEnd, 'marks' | 'review'>,
): void {
  if (review === undefined && marks === 0) {
    return;
  }
  const { arrived } = REVIEW_TEXT.sending;
  const what = review === undefined ? arrived.marks : arrived.review;
  vscode.window.setStatusBarMessage(
    `${what} ${REVIEW_TEXT.number}${number}`,
    ARRIVED_MS,
  );
}
