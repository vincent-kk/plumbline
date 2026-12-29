import * as vscode from 'vscode';
import type {
  ChangedFile,
  LineRange,
} from '@plumbline/core/features/pull-request/diff';
import type { PullThread } from '@plumbline/core/tools/github';
import { wholeTitle } from '#vscode/tools/revisions';
import { KEPT } from '../../constants/kept';
import { REVIEW_TEXT } from '../../constants/presentation';
import { COMMENTS } from '../../constants/views';
import type { UnsentComment } from '../../types/unsent';
import { keepLast } from '../keepLast';
import { openPairs } from '../open/openPairs';
import { pairKey } from '../open/pairKey';
import type { Pair } from '../open/pairOf';
import { moreComments, sentComment, waitingComment } from './commentText';
import { shownLine } from './lines/shownLine';
import { shownRanges } from './lines/shownRanges';

/** A comparison of all changes that is open. */
export interface Commented {
  readonly pair: Pair;
  readonly file: ChangedFile;
  /** The pull request and the commit that it is of, by `headName`. A tab can be older than what is read now. */
  readonly head: string;
  /**
   * For each line of both documents the one in the file, counted from 0, when comments are left out of them. Without it the
   * documents are the files.
   */
  readonly lines?: Readonly<Record<keyof Pair, readonly number[]>>;
}

/** One that is followed. */
interface Followed extends Commented {
  /** By what each holds, so that one that says the same stays as it is. */
  readonly boxes: Map<string, vscode.CommentThread>;
  /** Whether a tab had it, since it is followed before that opens. */
  wasOpen: boolean;
  /**
   * It is in no tab and has no boxes: another comparison of the file is open and has them, or its texts are gone with its tab.
   */
  isResting: boolean;
}

/** What is said about the lines of the pull request that is read. */
export interface Said {
  /** The account of the user. */
  readonly viewer: string;
  readonly threads: readonly PullThread[];
  readonly waiting: readonly UnsentComment[];
}

/** What the comments are made with. */
export interface CommentsNeeds {
  /** Tells what is said now. */
  readonly said: () => Said;
  /** Gives the lines of a file that take a comment. */
  readonly linesOf: (file: ChangedFile) => Promise<readonly LineRange[]>;
}

/** Comments beside the lines of comparisons, in VS Code's own boxes. */
export interface Comments extends vscode.Disposable {
  /** Shows what is said about a comparison that was opened, and lets the user comment on it. */
  follow(commented: Commented): void;
  /**
   * Lets nothing rest while a tab with several files is open, which can show any of them. It is known by its title.
   * @param pull - The `pullName` of what it was opened from.
   */
  followSeveral(title: string, pull: string): void;
  /** Whether such a tab is in front that was opened from other pull requests alone. */
  isSeveralOfOther(pull: string): boolean;
  /** Shows what is said now beside every comparison that is followed. */
  update(): void;
  /** Takes all of it away, as when another pull request is read. */
  clear(): void;
  /** Tells where a comment would go that the user wrote in a box; nothing for a box that is not of the reviewer. */
  placeOf(thread: vscode.CommentThread):
    | (Pick<Commented, 'head'> & {
        readonly place: Pick<UnsentComment, 'path' | 'line' | 'startLine'>;
      })
    | undefined;
}

const isSameFile = ({ file: one }: Commented, { file }: Commented) =>
  one.path === file.path &&
  one.oldId === file.oldId &&
  one.newId === file.newId;

/** Creates it with nothing to comment on. */
export function createComments({ linesOf, said }: CommentsNeeds): Comments {
  /** By the address of the right side. */
  const followed = new Map<string, Followed>();
  /** The pull requests of our tabs with several files, by their titles: VS Code does not tell which documents they show. */
  const several = new Map<string, string>();
  // VS Code adds the number of files to the title, and a tab that lacks files says in it which it has.
  const isTitleOf = (title: string, tab: vscode.Tab | undefined) =>
    tab !== undefined && wholeTitle(tab.label).startsWith(title);
  const isInTab = (title: string) =>
    vscode.window.tabGroups.all.some(({ tabs }) =>
      tabs.some((tab) => isTitleOf(title, tab)),
    );
  const create = () => {
    const controller = vscode.comments.createCommentController(
      COMMENTS.controller,
      REVIEW_TEXT.comments.title,
    );
    const { placeholder, prompt } = REVIEW_TEXT.comments;
    controller.options = { prompt, placeHolder: placeholder };
    controller.commentingRangeProvider = {
      provideCommentingRanges: async ({ lineCount, uri }) => {
        const found = followed.get(String(uri));
        const lines = found ? await linesOf(found.file) : [];
        return shownRanges(found?.lines?.right, lines)
          .filter(({ start }) => start < lineCount)
          .map(
            ({ end, start }) =>
              new vscode.Range(start, 0, Math.min(end, lineCount) - 1, 0),
          );
      },
    };
    return controller;
  };
  /** Made with the first comparison, since VS Code shows a panel for comments as soon as there is one. */
  let created: vscode.CommentController | undefined;
  /** @param place - By the numbers of the file, counted from 1. */
  const boxOf = (
    { lines, pair }: Commented,
    side: keyof Pair,
    place: { readonly line: number; readonly startLine?: number | undefined },
    comments: readonly vscode.Comment[],
  ) => {
    created ??= create();
    const { line, startLine = line } = place;
    const [first, last] = [
      shownLine(lines?.[side], startLine - 1),
      shownLine(lines?.[side], line - 1),
    ];
    const box = created.createCommentThread(
      vscode.Uri.parse(pair[side], true),
      new vscode.Range(Math.min(first.at, last.at), 0, last.at, 0),
      comments,
    );
    box.canReply = false;
    const { leftOut, title } = REVIEW_TEXT.comments;
    const [before, after] = leftOut;
    box.label = last.isLeftOut ? `${title}: ${before} ${line}${after}` : title;
    return box;
  };
  const show = (one: Followed) => {
    const { boxes, file, isResting } = one;
    const now = said();
    const { viewer } = now;
    const { threads, waiting } = isResting ? { threads: [], waiting: [] } : now;
    const wanted = new Map<string, () => vscode.CommentThread>();
    threads.forEach((thread) => {
      const { comments, isResolved, line, path, side, startLine } = thread;
      if (path === file.path && line !== undefined) {
        wanted.set(JSON.stringify([viewer, thread]), () => {
          const left = thread.commentCount - comments.length;
          const at = side === 'head' ? 'right' : 'left';
          const box = boxOf(one, at, { line, startLine }, [
            ...comments.map((sent) => sentComment(sent, viewer)),
            ...(left > 0 ? [moreComments(left)] : []),
          ]);
          box.state = isResolved
            ? vscode.CommentThreadState.Resolved
            : vscode.CommentThreadState.Unresolved;
          box.collapsibleState = isResolved
            ? vscode.CommentThreadCollapsibleState.Collapsed
            : vscode.CommentThreadCollapsibleState.Expanded;
          return box;
        });
      }
    });
    waiting.forEach((comment) => {
      if (comment.path === file.path) {
        wanted.set(JSON.stringify([viewer, comment]), () => {
          const shown = [waitingComment(comment, viewer)];
          const box = boxOf(one, 'right', comment, shown);
          box.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
          return box;
        });
      }
    });
    [...boxes]
      .filter(([key]) => !wanted.has(key))
      .forEach(([key, box]) => {
        box.dispose();
        boxes.delete(key);
      });
    wanted.forEach((make, key) => {
      if (!boxes.has(key)) {
        boxes.set(key, make());
      }
    });
  };
  const forget = (key: string) => {
    followed.get(key)?.boxes.forEach((box) => box.dispose());
    followed.delete(key);
  };
  /** Has VS Code list no conversation twice, nor beside texts that are gone. */
  const settle = () => {
    const open = openPairs();
    const isOpen = ({ pair }: Commented) => open.has(pairKey(pair));
    const all = [...followed.values()];
    const showsSeveral = [...several.keys()].some(isInTab);
    for (const one of all) {
      one.wasOpen ||= isOpen(one);
      const isResting =
        one.wasOpen &&
        !isOpen(one) &&
        (one.lines !== undefined ||
          (!showsSeveral &&
            all.some((other) => isOpen(other) && isSameFile(one, other))));
      if (isResting !== one.isResting) {
        one.isResting = isResting;
        show(one);
      }
    }
  };
  /**
   * A closed tab leaves its boxes behind, and one pull request can have thousands of files: only the last ones stay, for the
   * user can go back to one. A tab with several files can show any of them.
   */
  const forgetOldClosed = (current: string) => {
    if ([...several.keys()].some(isInTab)) {
      return;
    }
    const open = openPairs();
    const closed = [...followed].filter(
      ([key, { pair, wasOpen }]) =>
        key !== current && wasOpen && !open.has(pairKey(pair)),
    );
    closed.slice(0, -KEPT.comparisons).forEach(([key]) => forget(key));
  };
  const listening = vscode.window.tabGroups.onDidChangeTabs(settle);
  return {
    follow: (commented) => {
      created ??= create();
      const key = commented.pair.right;
      forget(key);
      // One that rests can come back, as a tab does that moves to another group, but not after the next one was opened.
      [...followed]
        .filter(([, { isResting, lines }]) => isResting && lines !== undefined)
        .forEach(([closed]) => forget(closed));
      const state = { wasOpen: false, isResting: false };
      const one = { ...commented, boxes: new Map(), ...state };
      followed.set(key, one);
      show(one);
      settle();
      forgetOldClosed(key);
    },
    followSeveral: (title, pull) =>
      keepLast(several, title, pull, KEPT.comparisons, isInTab),
    isSeveralOfOther: (pull) => {
      const { activeTab } = vscode.window.tabGroups.activeTabGroup;
      const pulls = [...several]
        .filter(([title]) => isTitleOf(title, activeTab))
        .map(([, one]) => one);
      return pulls.length > 0 && !pulls.includes(pull);
    },
    update: () => followed.forEach(show),
    clear: () => [...followed.keys()].forEach(forget),
    placeOf: ({ range, uri }) => {
      const found = followed.get(String(uri));
      if (found === undefined || range === undefined) {
        return undefined;
      }
      const [start, end] = [range.start.line, range.end.line].map((at) =>
        found.lines === undefined ? at : found.lines.right[at],
      );
      if (start === undefined || end === undefined) {
        return undefined;
      }
      const [first, line] = [start + 1, end + 1];
      return {
        head: found.head,
        place: {
          ...{ path: found.file.path, line },
          ...(first < line && { startLine: first }),
        },
      };
    },
    dispose: () => {
      listening.dispose();
      created?.dispose();
    },
  };
}
