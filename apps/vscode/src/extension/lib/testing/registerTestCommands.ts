import * as vscode from 'vscode';
import type { Reviewer } from '#vscode/features/pull-request';
import type { StreamPace } from './utils/pacedChunks';

/** Gives a window test the state of the lenses. */
const SNAPSHOT = 'plumbline.test.snapshot';
/** Gives it the tab of the graph. */
const GRAPH = 'plumbline.test.graph';
/** Has the reviewer do what a press in its page asks. */
const REVIEW = 'plumbline.test.pressReview';
/** Sets the pace of the blame engine's streamed git output. */
const PACE = 'plumbline.test.paceStreams';

/** Registers the commands by which a test in a real window looks inside. Call it in test mode only. */
export const registerTestCommands = ({
  graph,
  hearReview,
  setPace,
  snapshot,
}: {
  readonly snapshot: () => unknown;
  readonly graph: () => unknown;
  readonly hearReview: Reviewer['hear'];
  readonly setPace: (next: StreamPace) => void;
}): vscode.Disposable =>
  vscode.Disposable.from(
    vscode.commands.registerCommand(SNAPSHOT, snapshot),
    vscode.commands.registerCommand(GRAPH, graph),
    vscode.commands.registerCommand(REVIEW, hearReview),
    vscode.commands.registerCommand(PACE, setPace),
  );
