import type * as vscode from 'vscode';
import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import { POLICY } from '../../constants/policy';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameDependencies } from '../../types/blameDependencies';
import { commitText, type LineText } from './commitText';
import { lineKey, shownLine, type ShownLine } from './shownLine';

const both = (text: string): LineText => ({ text, spoken: text });

/** The address of the file in a place or a key, before the number of the line. */
const fileOf = (place = '') => place.slice(0, place.lastIndexOf('#'));

/** A text, and the line it is about as `lineKey` names it. */
export interface ToldLine extends LineText {
  readonly key: string;
}

/**
 * Keeps what the item says of the line of the cursor (card `len-26`). It is another text only once the cursor
 * rests on a line and that line's text is known. The one before stays until then, so that nothing flickers,
 * but for `longWaitMs` at most, since it names somebody who did not write the line. A move within a file whose blame is
 * there begins that time anew, so that it stays while a key is held.
 * @param records - The open documents' records, by URI.
 * @param onText - Called when the text is another one, or about another line.
 * @returns `follow`, to be called after anything it depends on may have changed, and `current`.
 */
export function createLineTeller(
  deps: Pick<
    BlameDependencies,
    'commits' | 'nowSeconds' | 'pullRequests' | 'readCutCommits'
  >,
  records: ReadonlyMap<string, DocumentRecord>,
  onText: () => void,
): vscode.Disposable & { follow(): void; current(): ToldLine | undefined } {
  let told: ToldLine | undefined;
  let place: string | undefined;
  let timer: NodeJS.Timeout | undefined;
  /** Runs while the text is about another line than that of the cursor. */
  let late: NodeJS.Timeout | undefined;
  const tell = ({ spoken, text }: LineText, line: ShownLine) => {
    clearTimeout(late);
    late = undefined;
    const key = lineKey(line);
    const isOther =
      key !== told?.key || text !== told.text || spoken !== told.spoken;
    told = { key, spoken, text };
    if (isOther) {
      onText();
    }
  };
  const giveUp = () => {
    late = undefined;
    const now = shownLine(records);
    if (lineKey(now) !== told?.key) {
      tell(both(''), now);
    }
  };
  const tellCommit = async (at: ShownLine & { readonly kind: 'commit' }) => {
    const { commit, worktree } = at;
    const [infos, cut] = await Promise.all([
      deps.commits.read(worktree, [commit]),
      deps.readCutCommits(worktree),
    ]);
    const info = infos.ok ? infos.value.get(commit) : undefined;
    const now = shownLine(records);
    const isSame =
      timer === undefined && now.kind === 'commit' && now.commit === commit;
    if (isSame) {
      // At the end of a shallow clone the line can be older than its commit, which there is no room to say.
      const trace = cut.has(commit)
        ? undefined
        : deps.pullRequests.get(worktree, commit);
      const text = info && commitText(info, trace, deps.nowSeconds());
      tell(text ?? both(''), now);
    }
  };
  const read = () => {
    timer = undefined;
    const now = shownLine(records);
    const { noBlame } = PRESENTATION.statusItem;
    if (now.kind === 'commit') {
      void tellCommit(now);
    } else if (now.kind !== 'unknown') {
      const isNone = now.kind === 'none';
      tell(
        isNone ? { text: '', spoken: noBlame } : both(COMMIT_TEXT.notCommitted),
        now,
      );
    }
  };
  return {
    follow: () => {
      const now = shownLine(records);
      const isMoved = now.place !== place;
      if (isMoved) {
        place = now.place;
        clearTimeout(timer);
        timer = setTimeout(read, POLICY.statusRestMs);
        // The text stays while a key is held, but for that of another file.
        if (now.kind !== 'unknown' && fileOf(told?.key) === fileOf(now.place)) {
          clearTimeout(late);
          late = undefined;
        }
      }
      if (lineKey(now) !== told?.key) {
        late ??= setTimeout(giveUp, POLICY.longWaitMs);
      }
      if (timer === undefined) {
        read();
      }
    },
    current: () => told,
    dispose: () => {
      [timer, late].forEach(clearTimeout);
      place = undefined;
      timer = undefined;
    },
  };
}
