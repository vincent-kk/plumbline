import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import type { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { RepoChange } from '@plumbline/tools/repo';
import { createGraphReader } from '../../lib/reader/createGraphReader';
import type { GraphRequest } from '../../types/graphReader';
import type { ChosenRefs, GraphRefs } from '../../types/graphRefs';
import type { GraphPiece } from '../../types/graphRows';
import { graphRowsOf } from './graphRowsOf';

/** A change that a watch heard and that is about nothing a graph shows. */
export const NOTHING: RepoChange = {
  ...{ head: false, refs: false, shallow: false, grafts: false },
  ...{ gone: false, stopped: false },
};

/**
 * Makes the graph of a repository with what it told and which calls it made.
 * @param heard - Called with every piece, after it was noted.
 */
export function readerFixture(
  repository: TestRepository,
  from = testRunner(),
  heard = () => {},
) {
  const { runner, calls } = countingRunner(from);
  const told = {
    ...{ refs: [] as ChosenRefs[], pieces: [] as GraphPiece[] },
    /** All references, whatever was chosen. */
    found: [] as GraphRefs[],
  };
  const reader = createGraphReader(
    { runner, nowSeconds: () => Date.UTC(2026, 0, 2) / 1000 },
    {
      onRefs: (chosen) => told.refs.push(chosen),
      onFound: (refs) => told.found.push(refs),
      onPiece: (piece) => {
        told.pieces.push(piece);
        heard();
      },
    },
  );
  const request: GraphRequest = {
    worktree: repository.worktree(),
    choice: {},
    order: 'date',
    firstParentOnly: false,
  };
  /** Reads and gives the calls and what was told because of it. */
  const read = async (
    more: Partial<GraphRequest> = {},
    change?: RepoChange,
  ) => {
    calls.length = told.refs.length = told.pieces.length = 0;
    const ended = await reader.read({ ...request, ...more }, change);
    return {
      ended,
      calls: calls.map(([, subcommand]) => subcommand),
      refs: told.refs.map(({ refs }) => refs.branches.map(({ name }) => name)),
      rows: graphRowsOf(told.pieces).map(({ commit }) => commit),
      pieces: told.pieces.length,
    };
  };
  return { reader, read, request, told };
}
