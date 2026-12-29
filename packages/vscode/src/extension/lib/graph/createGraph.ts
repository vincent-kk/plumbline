import { createGraphTab, GRAPH_STYLE } from '#vscode/features/graph';
import { readChanges } from '@plumbline/core/features/pull-request/diff';
import type { GitRunner } from '@plumbline/core/tools/git';
import {
  optimizeRepository,
  type ChangeGate,
} from '@plumbline/core/tools/repo';
import { SCREENS } from '../../constants/screens';

type TabOptions = Parameters<typeof createGraphTab>[0];

/** What the graph shares with the other views. */
interface GraphOptions extends Pick<
  TabOptions,
  | 'actions'
  | 'commits'
  | 'filesView'
  | 'folder'
  | 'commitPieces'
  | 'keepFilesView'
  | 'noteLog'
  | 'pullRequests'
  | 'repositories'
  | 'store'
> {
  readonly runner: GitRunner;
  /** Tells every view once of an operation, however much it changes. */
  readonly gate: Pick<ChangeGate, 'watch'>;
}

/** Joins the graph to the window. It opens nothing and starts no git. */
export function createGraph({
  gate,
  runner,
  ...shared
}: GraphOptions): ReturnType<typeof createGraphTab> {
  const nowSeconds = () => Math.floor(Date.now() / 1000);
  return createGraphTab({
    ...{ ...shared, runner, nowSeconds, watch: gate.watch },
    compare: (wt, older, newer, signal) =>
      readChanges(runner, wt, { base: older, head: newer }, signal),
    optimize: async (wt) => (await optimizeRepository(runner, wt)).ok,
    style: GRAPH_STYLE,
    icon: SCREENS.graph.icon,
  });
}
