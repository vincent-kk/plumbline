import type * as vscode from 'vscode';
import { CODE_LENS_TEXT } from '../constants/codeLens';
import { COMMIT_ACTS, shortId } from '#vscode/tools/commit-facts';
import type {
  BlamedDocument,
  FunctionLink,
  LineLink,
} from '#vscode/features/blame';
import type { CodeLensDependencies } from '../types/codeLensDependencies';
import type { PullSlots } from './pulls/createPullSlots';
import { authorsTitle } from './authorsTitle';
import type { LensTimings } from './createLensTimings';
import type { ReadNames } from './createReadNames';
import { symbolCommits } from './symbolCommits';
import type { SymbolLens } from './symbolLens';
import { symbolSummary, type SymbolSummary } from './symbolSummary';
import { timeTitle } from './timeTitle';

/** What a lens is filled with, and what is told of it. */
type ResolvingLens = Pick<
  CodeLensDependencies,
  'actionCommands' | 'authorsCommand' | 'commits' | 'nowSeconds'
> & {
  readonly names: Pick<ReadNames, 'keep'>;
  readonly slots: Pick<PullSlots, 'hide' | 'show'>;
  readonly timings: Pick<LensTimings, 'resolved'>;
};

/** The lens of a symbol whose lines have no commit to open, or of a document without a blame. */
const plain = (title: string): vscode.Command => ({ title, command: '' });

/**
 * Reads the names of a symbol's commits and gives its lens a title and what a press does.
 * @param record - What is known of its document.
 */
export async function resolveLens(
  { names, slots, timings, ...deps }: ResolvingLens,
  record: BlamedDocument | undefined,
  { endLine, name, role, slot, startLine, uri }: SymbolLens,
): Promise<vscode.Command> {
  const blame = record?.answer?.blame;
  if (blame === undefined || record?.file === undefined) {
    return plain('');
  }
  // Of the same table: another one can come while the names are read.
  const { cut } = record;
  const { worktree } = record.file;
  const commits = symbolCommits(blame, startLine, endLine);
  const infos = await deps.commits.read(worktree, [...commits]);
  if (infos.ok) {
    names.keep(record, commits, infos.value);
  }
  const read = infos.ok ? infos.value : new Map();
  const summary = symbolSummary(blame, startLine, endLine, read);
  const { latest } = summary;
  const titleOf = {
    time: (it: SymbolSummary) => timeTitle(it, deps.nowSeconds()),
    authors: authorsTitle,
  };
  const title = titleOf[role](summary);
  if (title !== '') {
    timings.resolved(record, startLine);
  }
  if (role === 'authors') {
    const link: FunctionLink = {
      uri,
      line: startLine,
      lastLine: endLine,
      name,
    };
    return {
      title,
      tooltip: CODE_LENS_TEXT.authorsTip,
      command: deps.authorsCommand,
      arguments: [link],
    };
  }
  if (latest === undefined) {
    return plain(title);
  }
  const { commit, line } = latest;
  if (cut?.has(commit)) {
    slots.hide(uri, startLine);
  } else {
    slots.show(uri, startLine, worktree, commit, slot);
  }
  const { actions } = COMMIT_ACTS;
  const link: LineLink = { uri, line, commit };
  return {
    title,
    tooltip: `${actions.openCommit.text} ${shortId(commit)}`,
    command: deps.actionCommands.openCommit,
    arguments: [link],
  };
}
