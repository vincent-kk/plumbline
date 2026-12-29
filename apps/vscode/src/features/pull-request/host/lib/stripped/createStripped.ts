import * as vscode from 'vscode';
import { cleanText } from '@plumbline/core/tools/safe-text';
import type {
  CommentJudge,
  WithoutComments,
} from '@plumbline/core/features/pull-request/diff';
import { compare } from '#vscode/tools/revisions';
import { REVIEW_TEXT } from '../../constants/presentation';
import {
  CAN_RETURN_CONTEXT_KEY,
  CAN_STRIP_CONTEXT_KEY,
} from '../../constants/views';
import { tellBriefly } from '../tellBriefly';
import type { FileOnDisk, FileWay } from '../open/createFileWay';
import { createOffers, type Offers } from '../open/createOffers';
import { openPairs } from '../open/openPairs';
import { pairKey } from '../open/pairKey';
import { pairOf, type Pair } from '../open/pairOf';
import { createTexts } from './createTexts';
import { leftOut } from './leftOut';
import { whyNothing } from './whyNothing';

/** A comparison that can be shown without comments. */
export interface Strippable {
  readonly path: string;
  /** Both commits, for the title. */
  readonly span: string;
  /** The file on the disk, if the comparison leads to it. */
  readonly onDisk?: FileOnDisk;
  readonly read: (
    signal: AbortSignal,
  ) => ReturnType<CommentJudge['withoutComments']>;
  /** Hears of the comparison without comments before it comes into a tab, each time that it does. */
  readonly onMade: (made: MadeWithout) => void;
  /** Opens the comparison itself again, and gives it the focus. */
  readonly back: () => Promise<void>;
}

/** A comparison without comments that was made of another one. */
export interface MadeWithout {
  readonly pair: Pair;
  /** For each line of both documents the one in the file, counted from 0. */
  readonly lines: Readonly<Record<keyof Pair, readonly number[]>>;
}

/**
 * Compares the texts of comparisons without their comments. A press turns that on for the whole window, and every comparison is
 * opened so from then on until it is turned off.
 */
export interface Stripped extends vscode.Disposable {
  /** Offers it whenever a tab with this comparison is in front, now or later. */
  readonly offer: Offers<Strippable>['offer'];
  /** Offers it again once its tab is there, as `Offers` tells. */
  readonly restore: Offers<Strippable>['restore'];
  /**
   * Opens a comparison that was chosen: itself, or without comments while that is on. One of which nothing can be left out is opened
   * itself. It opens nothing when another one was chosen meanwhile, or when the user went to another tab.
   * @param openItself - Opens the comparison itself.
   */
  choose(
    pair: Pair,
    strippable: Strippable | undefined,
    openItself: () => Promise<void>,
  ): Promise<void>;
  /**
   * Turns it on, and opens the comparison in front so, or says for a moment why it stays as it is. It does neither when something else
   * came to the front meanwhile, where it would take the place of what the user went to.
   */
  open(): Promise<void>;
  /**
   * Turns it off, goes from the comparison without comments in front to the one that it was made of, and closes its tab. In a
   * comparison of which nothing was left out nothing else changes.
   */
  back(): Promise<void>;
}

/**
 * Creates it turned off, with nothing to offer.
 * @param fileWay - Leads to the file from a comparison without comments too.
 */
export function createStripped(
  fileWay: Pick<FileWay, 'offer' | 'restore'>,
): Stripped {
  const texts = createTexts();
  let isOn = false;
  /**
   * The comparisons from which it can be turned off, with the way back from those without comments. One without a way is a comparison itself, of
   * which nothing was left out. They hold no text.
   */
  const ways = createOffers<Partial<Pick<Strippable, 'back'>>>(
    CAN_RETURN_CONTEXT_KEY,
    (_, { back }) => isOn || back !== undefined,
  );
  const offered = createOffers<Strippable>(
    CAN_STRIP_CONTEXT_KEY,
    (pair) => !(isOn && ways.has(pair)),
  );
  /** Opens again what was made of a comparison, by the documents of that. */
  const made = new Map<
    string,
    { pair: Pair; open: (now: Strippable) => Promise<void> }
  >();
  /**
   * Those that were opened, until the last of them is in front. Their tabs can come while another one is read, which is no step of
   * the user.
   */
  const coming = new Set<string>();
  let last: string | undefined;
  let opening = new AbortController();
  const begin = () => {
    opening.abort();
    opening = new AbortController();
    return opening.signal;
  };
  const turn = (next: boolean) => {
    isOn = next;
    offered.update();
    ways.update();
  };
  const frontTab = () => vscode.window.tabGroups.activeTabGroup.activeTab;
  const isInFront = (pair: Pair) => {
    const now = pairOf(frontTab());
    return now !== undefined && pairKey(now) === pairKey(pair);
  };
  const start = (pair: Pair, openIt: () => Promise<void>) => {
    last = pairKey(pair);
    if (coming.size > 0 || !isInFront(pair)) {
      coming.add(last);
    }
    return openIt();
  };
  const listening = vscode.window.tabGroups.onDidChangeTabs(() => {
    const now = pairOf(frontTab());
    if (now !== undefined && pairKey(now) === last) {
      coming.clear();
    }
  });
  const keepWhole = (pair: Pair) => {
    ways.offer(pair, {});
    offered.update();
  };
  /** Opens the texts of an answer. */
  const show = async (
    of: Pair,
    strippable: Strippable,
    { base, baseLines, head, headLines }: WithoutComments,
    keepsFocus?: true,
  ) => {
    const { path, span } = strippable;
    const [left, right] = [texts.add(path, base), texts.add(path, head)];
    const pair = { left: String(left), right: String(right) };
    const without = { pair, lines: { left: baseLines, right: headLines } };
    const title = `${cleanText(path)} ${REVIEW_TEXT.stripped.title} (${span})`;
    const isOpen = openPairs();
    [...made]
      .filter(([, one]) => !isOpen.has(pairKey(one.pair)))
      .forEach(([key]) => made.delete(key));
    /** The same texts can be of a commit and of all changes, so all that belongs to them is of whoever opens them now. */
    const openFor = async (
      { back, onDisk, onMade }: Strippable,
      options?: { readonly keepsFocus: true },
    ) => {
      const file = onDisk && { ...onDisk, lines: headLines };
      // Before its tab is there, for that is when VS Code is told of them.
      ways.offer(pair, { back });
      if (file !== undefined) {
        fileWay.offer(pair, file);
      }
      onMade(without);
      try {
        await start(pair, () => compare(left, right, title, options));
      } catch (error) {
        const both = [pair.left, pair.right];
        const isThere = vscode.workspace.textDocuments.some(({ uri }) =>
          both.includes(String(uri)),
        );
        // Without a document nothing is ever closed, which is what forgets a text.
        if (!isThere) {
          [left, right].forEach(texts.remove);
          made.delete(pairKey(of));
        }
        throw error;
      }
      ways.restore(pair, { back });
      if (file !== undefined) {
        fileWay.restore(pair, file);
      }
    };
    made.set(pairKey(of), {
      pair,
      open: (now) => openFor(now, { keepsFocus: true }),
    });
    await openFor(strippable, keepsFocus && { keepsFocus });
  };
  return {
    offer: offered.offer,
    restore: offered.restore,
    choose: async (pair, strippable, openItself) => {
      const signal = begin();
      if (!isOn || strippable === undefined) {
        return start(pair, openItself);
      }
      const before = made.get(pairKey(pair));
      if (before !== undefined && openPairs().has(pairKey(before.pair))) {
        return before.open(strippable);
      }
      const [front, own] = [frontTab()?.label, new Set(coming)];
      const answer = await strippable.read(signal).catch(() => undefined);
      const now = pairOf(frontTab());
      const isOwn = now !== undefined && own.has(pairKey(now));
      if (signal.aborted || (frontTab()?.label !== front && !isOwn)) {
        return;
      }
      const found = leftOut(answer);
      if (isOn && found !== undefined) {
        return show(pair, strippable, found, true);
      }
      if (found !== undefined) {
        return start(pair, openItself);
      }
      keepWhole(pair);
      await start(pair, openItself);
      ways.restore(pair, {});
      offered.update();
    },
    open: async () => {
      const found = offered.inFront();
      if (found === undefined) {
        return;
      }
      const signal = begin();
      turn(true);
      const { pair, value } = found;
      const answer = await value.read(signal).catch(() => undefined);
      if (signal.aborted || !isInFront(pair)) {
        return;
      }
      const differing = leftOut(answer);
      if (differing !== undefined) {
        await show(pair, value, differing);
        return;
      }
      keepWhole(pair);
      tellBriefly(whyNothing(value.path, answer));
    },
    back: async () => {
      const found = ways.inFront();
      if (found === undefined) {
        return;
      }
      turn(false);
      const { back } = found.value;
      if (back === undefined) {
        return;
      }
      begin();
      await back();
      // A tab that is only looked at has given its place to the other one already.
      const left = vscode.window.tabGroups.activeTabGroup.tabs.filter((tab) => {
        const pair = pairOf(tab);
        return pair !== undefined && pairKey(pair) === pairKey(found.pair);
      });
      if (left.length > 0) {
        await vscode.window.tabGroups.close(left, true);
      }
    },
    dispose: () => {
      opening.abort();
      listening.dispose();
      [offered, ways, texts].forEach((one) => one.dispose());
    },
  };
}
