import type { ThreadComment } from '@plumbline/core/tools/github';
import * as vscode from 'vscode';
import { shownText } from '@plumbline/core/tools/safe-text';
import { REVIEW_TEXT } from '../../constants/presentation';
import { COMMENTS } from '../../constants/views';
import type { UnsentComment } from '../../types/unsent';
import { accountText } from '../accounts/accountText';

/** A comment that waits, as VS Code gives it back when one of its buttons is pressed. */
export interface WaitingComment extends vscode.Comment {
  readonly id: string;
}

/**
 * Makes a comment that is on GitHub. Its body stays a `string`, which VS Code draws letter by letter: as a `MarkdownString`
 * it would load the pictures of a stranger and run the commands of their links.
 * @param viewer - The account of the user.
 */
export const sentComment = (
  { author, body, createdAt }: ThreadComment,
  viewer: string,
): vscode.Comment => ({
  author: {
    name:
      author === undefined
        ? REVIEW_TEXT.comments.gone
        : accountText(author, viewer),
  },
  body: shownText(body.replaceAll('\r\n', '\n')),
  mode: vscode.CommentMode.Preview,
  timestamp: new Date(createdAt * 1000),
});

/** Says how many more comments a conversation has, which are read on its page. */
export const moreComments = (count: number): vscode.Comment => ({
  author: { name: REVIEW_TEXT.comments.title },
  body: `${count} ${REVIEW_TEXT.comments.more[count === 1 ? 0 : 1]}`,
  mode: vscode.CommentMode.Preview,
});

/**
 * Makes a comment of the user that was not sent yet, and says so.
 * @param viewer - The account of the user, by which GitHub names the comment once it is sent.
 */
export const waitingComment = (
  { body, id }: UnsentComment,
  viewer: string,
): WaitingComment => ({
  ...{ id, body, contextValue: COMMENTS.waiting },
  author: { name: accountText(viewer, viewer) },
  label: REVIEW_TEXT.comments.waiting,
  mode: vscode.CommentMode.Preview,
});
