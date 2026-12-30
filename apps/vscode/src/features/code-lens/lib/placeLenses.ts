import * as vscode from 'vscode';
import type { FileBlame } from '@plumbline/tools/blame-engine';
import type { Sha } from '@plumbline/tools/git';
import { CODE_LENS_FORM, type CodeLensForm } from '../constants/codeLens';
import type {
  BlamedDocument,
  LineLink,
  PullCommands,
} from '#vscode/features/blame';
import type { PullSlots } from './pulls/createPullSlots';
import type { PullSlot } from './pulls/pullSlot';
import type { ReadNames } from './createReadNames';
import type { LensTarget } from './lensTargets';
import { symbolCommits } from './symbolCommits';
import { SymbolLens } from './symbolLens';
import { symbolSummary } from './symbolSummary';

/** What the lenses of a document are placed by. */
export interface LensPlaces {
  /** By URI. */
  readonly uri: string;
  /** The very record of the document, by which its names are found. */
  readonly record: BlamedDocument;
  readonly blame: FileBlame;
  /** The declarations that get lenses. */
  readonly targets: readonly LensTarget[];
  readonly form: CodeLensForm;
  /** The commits at which a shallow clone ends, which can be named for older lines: none of them has a pull request here. */
  readonly cut: ReadonlySet<Sha>;
}

/**
 * Places the lenses of symbols: by whom and when it was changed last, which are filled when they are seen, and then the pull
 * request of that change, which is made whole here. Here alone the form decides who has a lens for the authors.
 */
export function placeLenses(
  { blame, cut, form, record, targets, uri }: LensPlaces,
  slots: Pick<PullSlots, 'of'>,
  names: Pick<ReadNames, 'of'>,
  { lookUp, openPull }: Pick<PullCommands, 'lookUp' | 'openPull'>,
): vscode.CodeLens[] {
  const { file } = record;
  /** It is a text when pressing it could do nothing. */
  const pullLens = (range: vscode.Range, slot: PullSlot, target: LineLink) => {
    const { title, tooltip, action } = slot;
    const command =
      action === undefined ? '' : action === 'open' ? openPull : lookUp;
    const lens = new vscode.CodeLens(range);
    lens.command = { title, tooltip, command, arguments: [target] };
    return lens;
  };
  return targets.flatMap(({ name, startLine, endLine }) => {
    const commits = symbolCommits(blame, startLine, endLine);
    const read = names.of(record, commits);
    const { latest } = symbolSummary(blame, startLine, endLine, read);
    const slot =
      latest && file && !cut.has(latest.commit)
        ? slots.of(file.worktree, latest.commit)
        : undefined;
    // VS Code orders the lenses of a line by their ranges.
    const at = (column: number) =>
      new vscode.Range(startLine, column, startLine, column);
    const hasAuthors =
      commits.length > 0 && form !== CODE_LENS_FORM.recentChange;
    return [
      ...(hasAuthors
        ? [new SymbolLens(at(0), uri, startLine, endLine, 'authors', name)]
        : []),
      new SymbolLens(at(1), uri, startLine, endLine, 'time', name, slot),
      ...(slot && latest
        ? [
            pullLens(at(2), slot, {
              uri,
              line: latest.line,
              commit: latest.commit,
            }),
          ]
        : []),
    ];
  });
}
