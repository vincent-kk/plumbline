import type { Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { CODE_LENS_POLICY } from '../../constants/codeLens';
import type { CodeLensDependencies } from '../../types/codeLensDependencies';
import type { LineSpan } from '#vscode/features/blame';
import { pullSlot, type PullSlot } from './pullSlot';

/** The pull request slots of the code lenses VS Code resolved. */
export interface PullSlots {
  /** Gives the slot of a commit now. */
  of(wt: RepoWorktree, commit: Sha): PullSlot | undefined;
  /**
   * Keeps the commit of a lens watched and its slot current.
   * @param uri - The lens's document.
   * @param line - The lens's line, from 0. The next slot shown there takes its place.
   * @param drawn - The slot that stands there. When another one is known by now, `onStale` is
   *   called as for a later answer.
   */
  show(
    uri: string,
    line: number,
    wt: RepoWorktree,
    commit: Sha,
    drawn: PullSlot | undefined,
  ): void;
  /** Forgets the slot of a line whose lens has none now, whatever is found out. */
  hide(uri: string, line: number): void;
  /** The commits of the lenses of a document that stand on the given lines. */
  commitsOf(uri: string, ranges: readonly LineSpan[]): readonly Sha[];
  /** Forgets a closed document. */
  close(uri: string): void;
  dispose(): void;
}

/** A slot as it was drawn last. */
interface DrawnSlot {
  readonly wt: RepoWorktree;
  readonly commit: Sha;
  /** The slot as a text that can be compared. */
  readonly text: string | undefined;
}

/**
 * Creates the slots.
 * @param onShown - Called when a line of a document got another commit than before, or none.
 * @param onStale - Called when a drawn slot differs from what is known now.
 */
export function createPullSlots(
  { pullRequests }: Pick<CodeLensDependencies, 'pullRequests'>,
  onShown: () => void,
  onStale: () => void,
): PullSlots {
  /** By document and line. */
  const documents = new Map<string, Map<number, DrawnSlot>>();
  let timer: NodeJS.Timeout | undefined;
  const slotOf = (wt: RepoWorktree, commit: Sha) =>
    pullSlot(pullRequests.get(wt, commit));
  const textOf = (wt: RepoWorktree, commit: Sha) =>
    JSON.stringify(slotOf(wt, commit));
  const compare = () => {
    timer = undefined;
    const isStale = [...documents.values()].some((slots) =>
      [...slots.values()].some(
        ({ wt, commit, text }) => textOf(wt, commit) !== text,
      ),
    );
    if (isStale) {
      // A slot whose lens is gone must not count as stale again.
      documents.forEach((slots) =>
        slots.forEach(({ wt, commit }, line) =>
          slots.set(line, { wt, commit, text: textOf(wt, commit) }),
        ),
      );
      onStale();
    }
  };
  const compareSoon = () => {
    timer ??= setTimeout(compare, CODE_LENS_POLICY.redrawMs);
  };
  const listening = pullRequests.onChange(compareSoon);
  return {
    of: slotOf,
    show: (uri, line, wt, commit, drawn) => {
      const slots = documents.get(uri) ?? new Map<number, DrawnSlot>();
      const isNew = slots.get(line)?.commit !== commit;
      const text = JSON.stringify(drawn);
      documents.set(uri, slots.set(line, { wt, commit, text }));
      if (isNew) {
        onShown();
      }
      if (text !== textOf(wt, commit)) {
        compareSoon();
      }
    },
    hide: (uri, line) => {
      if (documents.get(uri)?.delete(line)) {
        onShown();
      }
    },
    commitsOf: (uri, ranges) =>
      [...(documents.get(uri) ?? [])]
        .filter(([line]) =>
          ranges.some(({ start, end }) => start <= line && line <= end),
        )
        .map(([, { commit }]) => commit),
    close: (uri) => documents.delete(uri),
    dispose: () => {
      clearTimeout(timer);
      listening.dispose();
    },
  };
}
