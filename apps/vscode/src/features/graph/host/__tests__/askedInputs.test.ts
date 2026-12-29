// filid:contract AC-graph-host-asked
import { describe, expect, it } from 'vitest';
import { ROW_FLAG } from '@plumbline/core/features/graph/data';
import type { OperationName } from '@plumbline/core/features/graph/actions';
import { createHeldGraph } from '../lib/graph/createHeldGraph';
import { createFinder, NotTold, type Finder } from '../lib/runs/createFinder';
import { INPUT_MAKERS } from '../lib/runs/inputMakers';
import type { PageInputs } from '../types/pageInput';
import { idOf, piecesOf } from './helpers/piecesOf';

const commit = idOf(1);
const at = { row: 0, commit };
const stash = { row: 2, commit: idOf(3) };
const [main, side] = ['refs/heads/main', 'refs/remotes/o/side'];
const tag = 'refs/tags/v1';
const REMOTE = { remote: 'o' };

const graph = createHeldGraph(5);
piecesOf([
  [1, [2]],
  [2, []],
  [3, [2], ROW_FLAG.stash],
]).forEach(graph.add);
const refs = {
  branches: [{ ref: main, name: 'main', commit, committedAt: 0 }],
  remoteBranches: [
    { ref: side, remote: 'o', name: 'side', commit, committedAt: 0 },
  ],
  tags: [{ name: 'v1', commit }],
};
const LOST = 'refs/remotes/o/lost';
const gone = new Map([[LOST, commit]]);
const find = createFinder({ gone, graph, refs, remotes: ['o'] }, 5);

/** Gives what is made of an input, or why nothing is. */
const make = <N extends OperationName>(
  name: N,
  input: PageInputs[N],
  by: Finder = find,
) => {
  try {
    return INPUT_MAKERS[name](by, input);
  } catch (error) {
    return error instanceof NotTold ? error.reason : error;
  }
};

describe('what the page asks an operation with', () => {
  it('becomes the names and ids of what it was told', () => {
    const name = 'new';
    expect([
      make('switch-branch', { ref: main }),
      make('track-branch', { ref: side, name }),
      make('check-out-commit', at),
      make('create-branch', { ...at, name }),
      make('rename-branch', { ref: main, name }),
      make('delete-branch', { ref: main }),
      make('delete-remote-branch', { ref: side }),
      make('push-branch', { ref: main, ...REMOTE }),
      make('push-branch', { ref: main }),
      make('fetch', REMOTE),
      make('fetch', {}),
      make('pull', {}),
      make('cherry-pick', at),
      make('revert', at),
      make('merge', { ref: side }),
      make('rebase', { ref: tag }),
      make('reset', { ...at, mode: 'soft' }),
      make('drop-commit', at),
      make('forget-remote-branch', { ref: LOST, commit }),
    ]).toEqual([
      ...[{ branch: 'main' }, { remoteBranch: side, name }, { commit }],
      ...[{ name, commit }, { branch: 'main', name }, { branch: 'main' }],
      ...[{ remoteBranch: side }, { branch: 'main', remote: 'o' }],
      ...[{ branch: 'main' }, { remote: 'o' }, {}, {}, { commit }],
      ...[{ commit }, { ref: side }, { ref: tag }],
      ...[{ commit, mode: 'soft' }, { commit }],
      { remoteBranch: LOST, commit },
    ]);
    expect([
      make('create-tag', { ...at, name, message: 'm' }),
      make('create-tag', { ...at, name }),
      make('delete-tag', { ref: tag }),
      make('push-tag', { ref: tag, ...REMOTE }),
      make('delete-remote-tag', { ref: tag, ...REMOTE }),
      make('push-stash', { message: 'm' }),
      make('apply-stash', stash),
      make('drop-stash', stash),
      make('branch-from-stash', { ...stash, name }),
      make('abort', {}),
      make('continue', {}),
      make('rewrite', {
        groups: [{ commits: [{ row: 1, commit: idOf(2) }, at], message: 'm' }],
      }),
      make('undo-rewrite', { commit }),
    ]).toEqual([
      ...[{ name, commit, message: 'm' }, { name, commit }, { tag: 'v1' }],
      ...[
        { tag: 'v1', remote: 'o' },
        { tag: 'v1', remote: 'o' },
      ],
      ...[{ message: 'm' }, { stash: idOf(3) }, { stash: idOf(3) }],
      ...[{ stash: idOf(3), name }, {}, {}],
      { plan: { groups: [{ commits: [idOf(2), commit], message: 'm' }] } },
      { made: commit },
    ]);
  });

  it('is refused when the page holds another commit for the row', () => {
    const other = { row: 1, commit };
    expect([
      make('reset', { ...other, mode: 'hard' }),
      make('rewrite', { groups: [{ commits: [at] }, { commits: [other] }] }),
      make('drop-stash', { row: 2, commit }),
      make('forget-remote-branch', { ref: LOST, commit: idOf(2) }),
    ]).toEqual(Array(4).fill('stale-graph'));
  });

  it('is refused when the row is of another graph, but not a reference', () => {
    const older = createFinder({ graph, refs, remotes: [] }, 4);
    expect([
      make('revert', at, older),
      make('switch-branch', { ref: main }, older),
    ]).toEqual(['stale-graph', { branch: 'main' }]);
  });

  it('can be a local branch that the filters hide only for a switch', () => {
    const ref = 'refs/heads/hidden';
    const listed = [
      { ref, name: 'hidden' },
      { ref: side, name: 'side', remote: 'o' },
    ];
    const hiding = createFinder({ graph, listed, refs, remotes: [] }, 5);
    expect([
      make('switch-branch', { ref }, hiding),
      make('switch-branch', { ref: side }, hiding),
      make('delete-branch', { ref }, hiding),
    ]).toEqual([{ branch: 'hidden' }, 'not-shown', 'not-shown']);
  });

  it('is refused when the page was not told of it', () => {
    const none = createFinder({ refs, remotes: [] }, 5);
    expect([
      make('revert', { row: 3, commit }),
      make('revert', at, none),
      make('revert', stash),
      make('apply-stash', at),
      make('switch-branch', { ref: 'main' }),
      make('switch-branch', { ref: side }),
      make('track-branch', { ref: main, name: 'x' }),
      make('delete-tag', { ref: 'v1' }),
      make('merge', { ref: '--all' }),
      make('fetch', { remote: 'p' }),
      make('push-branch', { ref: main, ...REMOTE }, none),
      make('forget-remote-branch', { ref: side, commit }),
      make('forget-remote-branch', { ref: LOST, commit }, none),
    ]).toEqual(Array(13).fill('not-shown'));
  });
});
