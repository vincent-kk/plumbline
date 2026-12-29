import * as vscode from 'vscode';
import type { LineRange } from '@plumbline/core/features/pull-request/diff';
import { MOST_COMMENT_CHARACTERS } from '../../constants/commentLimit';
import { KEPT } from '../../constants/kept';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { OpenState } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import { giveBack } from '../giveBack';
import { sentText } from '../unsent/sentText';
import { headNow } from '../state/headNow';
import { pullName } from '../state/pullName';
import type { OwnWork } from '../unsent/createOwnWork';
import { keepLast } from '../keepLast';
import {
  createComments,
  type Commented,
  type CommentsNeeds,
} from './createComments';

/** Lets the user comment on the comparisons of the pull request that is read. */
export interface Commenting extends vscode.Disposable {
  /**
   * Shows what is said about a comparison of all changes, also about one without comments. One of another pull request or of older
   * commits has nothing to show and takes no comment.
   */
  follow(commented: Commented): void;
  /** Has a tab with several files show what is said, as `Comments` tells. Call it before that opens. */
  followSeveral(title: string, pull: string): void;
  /** Shows what is said now, and nothing of a pull request that is not read any more. */
  update(): void;
  /** Keeps what the user wrote in a box. What cannot be kept is given back. */
  add(reply: vscode.CommentReply): Promise<void>;
  /** Deletes a comment that waits. */
  remove(comment: unknown): Promise<void>;
}

/**
 * Creates it.
 * @param state - Gives the pull request that is read.
 * @param onNoneLeft - Called when the last comment was deleted, after which new commits can be shown.
 * @param isOfOther - Whether the comparison that the user writes in is of another pull request than this one. Two with the same last
 *   commit have the same document at the right, by which a box alone cannot tell them apart.
 */
export function createCommenting(
  { changedLines }: Pick<ReviewDependencies, 'changedLines'>,
  work: Pick<OwnWork, 'comment' | 'drop' | 'waiting'>,
  state: () => OpenState | undefined,
  onNoneLeft: () => void,
  isOfOther: (open: OpenState) => boolean,
): Commenting {
  const known = new Map<string, Promise<readonly LineRange[]>>();
  /** The commit that the comparisons which are followed belong to. */
  let shown: string | undefined;
  const linesOf: CommentsNeeds['linesOf'] = async (file) => {
    const { place } = state() ?? {};
    if (place === undefined) {
      return [];
    }
    const key = `${file.oldId} ${file.newId}`;
    const lines =
      known.get(key) ??
      changedLines(place.worktree, file).then(
        (read) => (read.ok ? read.value : []),
        () => [],
      );
    keepLast(known, key, lines, KEPT.files);
    const found = await lines;
    if (found.length === 0) {
      // It can have failed for the moment.
      known.delete(key);
    }
    return found;
  };
  const comments = createComments({
    linesOf,
    said: () => {
      const open = state();
      const { diff, opened } = open ?? {};
      const isHead = diff?.facts.head === opened?.facts.head;
      return {
        viewer: opened?.viewer ?? '',
        // Those of others are counted in the head of now, which is not read while comments wait for another commit.
        threads: isHead ? (opened?.threads ?? []) : [],
        waiting: open ? work.waiting(open).comments : [],
      };
    },
  });
  const { failed, moved, notRead, otherCommit, tooLong } = REVIEW_TEXT.comments;
  return {
    follow: (commented) => {
      if (commented.head === headNow(state())) {
        comments.follow(commented);
      }
    },
    followSeveral: comments.followSeveral,
    update: () => {
      const now = headNow(state());
      if (now !== shown) {
        shown = now;
        comments.clear();
      }
      comments.update();
    },
    add: async ({ text, thread }) => {
      const body = sentText(text);
      const open = state();
      const { head, place } = comments.placeOf(thread) ?? {};
      if (body === '') {
        return;
      }
      if (body.length > MOST_COMMENT_CHARACTERS) {
        await giveBack(tooLong, body);
        return;
      }
      const file = open?.diff?.files.find((one) => one.path === place?.path);
      if (
        open === undefined ||
        place === undefined ||
        file === undefined ||
        isOfOther(open) ||
        comments.isSeveralOfOther(pullName(open))
      ) {
        await giveBack(notRead, body);
        return;
      }
      const lines = await linesOf(file);
      // Something else can be read by now, whose lines and commit are others.
      if (head !== headNow(state())) {
        await giveBack(notRead, body);
        return;
      }
      const { line, startLine = line } = place;
      const isTaken = lines.some(
        ({ end, start }) => startLine > start && line <= end,
      );
      if (!isTaken) {
        await giveBack(moved, body);
        return;
      }
      try {
        if (await work.comment(open, { ...place, body })) {
          thread.dispose();
        } else {
          await giveBack(otherCommit, body);
        }
      } catch {
        await giveBack(failed, body);
      }
    },
    remove: async (comment) => {
      const open = state();
      const id =
        typeof comment === 'object' && comment !== null && 'id' in comment
          ? comment.id
          : undefined;
      const waiting = open ? work.waiting(open).comments : [];
      const found = waiting.find((one) => one.id === id);
      if (open !== undefined && found !== undefined) {
        await work.drop(open, found.id);
        if (waiting.length === 1) {
          onNoneLeft();
        }
      }
    },
    dispose: () => comments.dispose(),
  };
}
