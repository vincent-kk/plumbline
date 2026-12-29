import * as vscode from 'vscode';
import { KEPT } from '../../constants/kept';
import type { OpenState } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import type { Commented } from '../comments/createComments';
import { createDimming } from '../dimming/createDimming';
import { createStripped, type Strippable } from '../stripped/createStripped';
import { createFileWay } from './createFileWay';
import { keepLast } from '../keepLast';
import { headName } from '../state/headName';
import { pullName } from '../state/pullName';
import { findChange } from './findChange';
import { openPairs } from './openPairs';
import { pairKey } from './pairKey';
import { pairOf, type Pair } from './pairOf';
import { spanOf } from './spanOf';

/** Opens comparisons and knows which of them is in front. */
export interface Opener extends vscode.Disposable {
  /**
   * Opens a file of the files that are shown, without comments while that is turned on; nothing when they are of something else than
   * `of`.
   */
  open(state: OpenState, of: string, path: string): Promise<void>;
  /** Tells which of the comparisons of a pull request is in front. */
  inFront(state: OpenState): { of: string; path: string } | undefined;
  /** The path of the file that was opened last of the files that are shown; nothing when none was. */
  lastOpened(state: OpenState): string | undefined;
  /** Whether the comparison in front was opened for another pull request, which can have the same last commit. */
  isOfOther(state: OpenState): boolean;
  /** Leaves the comments out of the comparison in front, and of each that is opened from then on. */
  compareWithoutComments(): Promise<void>;
  /** Turns that off, and goes back to the comparison itself unless that is in front. */
  compareWithComments(): Promise<void>;
  /** Opens the file on the disk from either. */
  openComparedFile(): Promise<void>;
}

/**
 * Creates it with nothing opened.
 * @param changed - Called when another tab may be in front.
 * @param onOpened - Called with each comparison of all changes that was opened, and before one without comments is.
 */
export function createOpener(
  { checkout, comments }: Pick<ReviewDependencies, 'checkout' | 'comments'>,
  changed: () => void,
  onOpened: (commented: Commented) => void,
): Opener {
  /**
   * What each pair of documents was opened for last. The user can go back to one that is in no tab any more, so that some of
   * these are kept too.
   */
  const opened = new Map<string, { pull: string; of: string; path: string }>();
  const keep = (
    pair: Pair,
    about: { pull: string; of: string; path: string },
  ) => {
    const isOpen = openPairs();
    keepLast(opened, pairKey(pair), about, KEPT.comparisons, (key) =>
      isOpen.has(key),
    );
  };
  const frontAbout = () => {
    const pair = pairOf(vscode.window.tabGroups.activeTabGroup.activeTab);
    return pair && opened.get(pairKey(pair));
  };
  const dimming = createDimming();
  const fileWay = createFileWay();
  const stripped = createStripped(fileWay);
  const { tabGroups } = vscode.window;
  const listening = vscode.Disposable.from(
    tabGroups.onDidChangeTabs(changed),
    tabGroups.onDidChangeTabGroups(changed),
  );
  return {
    open: async (state, of, path) => {
      const { judged, place } = state;
      const change =
        judged?.comparison.of === of
          ? findChange(place, judged, path)
          : undefined;
      if (judged === undefined || change === undefined) {
        return;
      }
      const { comparison } = judged;
      const { file, pair, uri } = change;
      const about = { pull: pullName(state), of, path };
      const head = headName(state, comparison.head);
      // A comparison of one commit is about the past.
      const onDisk = uri &&
        of === '' && {
          uri,
          isHere: () => checkout.has(place.worktree, comparison.head),
        };
      const strippable: Strippable | undefined = comments && {
        ...{ path: file.path, span: spanOf(comparison) },
        ...(onDisk && { onDisk }),
        read: (signal) =>
          comments.withoutComments(place.worktree, file, signal),
        onMade: (made) => {
          keep(made.pair, about);
          if (of === '') {
            onOpened({ file, head, ...made });
          }
        },
        back: () => show(change.reopen),
      };
      /** Opens the comparison itself in one of its two ways, and all that belongs to it. */
      const show = async (openIt: () => Promise<void>) => {
        const tell = (how: 'offer' | 'restore') => {
          if (onDisk) {
            fileWay[how](pair, onDisk);
          }
          if (strippable !== undefined) {
            stripped[how](pair, strippable);
          }
        };
        // Before its tab is there, so that no button comes later than that.
        tell('offer');
        await openIt();
        tell('restore');
        changed();
        if (of === '') {
          onOpened({ file, head, pair });
        }
        if (comments !== undefined) {
          void dimming.follow(pair, (signal) =>
            comments.judge(place.worktree, file, signal),
          );
        }
      };
      keep(pair, about);
      await stripped.choose(pair, strippable, () => show(change.open));
    },
    inFront: (state) => {
      const found = frontAbout();
      return found?.pull === pullName(state)
        ? { of: found.of, path: found.path }
        : undefined;
    },
    lastOpened: (state) =>
      [...opened.values()].findLast(
        ({ of, pull }) => of === state.of && pull === pullName(state),
      )?.path,
    isOfOther: (state) => {
      const found = frontAbout();
      return found !== undefined && found.pull !== pullName(state);
    },
    compareWithoutComments: stripped.open,
    compareWithComments: stripped.back,
    openComparedFile: fileWay.open,
    dispose: () => {
      listening.dispose();
      dimming.dispose();
      stripped.dispose();
      fileWay.dispose();
    },
  };
}
