// filid:contract AC-graph-view-unsaved
import type { OperationName } from '@plumbline/core/features/graph/actions';
import { describe, expect, it } from 'vitest';
import { withUnsaved } from '../lib/operations/withUnsaved';
import { FACT_CASES, idAt } from './helpers/facts';
import { operatingFixture } from './helpers/operating';

const UNSAVED = ['src/a.ts'];
const SAFE = {
  head: { kind: 'branch', name: 'main', commit: idAt(1) },
} as const;
const isName = (name: string): name is OperationName => name in FACT_CASES;
/** What the question of an operation says of the text; nothing when it says or asks nothing. */
const toldBy = (operation: OperationName, choices: readonly string[] = []) => {
  const { answer, asked, start } = operatingFixture();
  start(operation);
  // A name is asked for before.
  asked[0]?.agree(choices);
  answer(operation, {}, { unsaved: UNSAVED });
  return asked
    .at(-1)
    ?.question.changes.find((text) => text.includes('src/a.ts'));
};

describe('text that is not saved in an editor', () => {
  it('is told by each operation that changes files, and by no other one', () => {
    const names = Object.keys(FACT_CASES).filter(isName);
    expect(names.filter((name) => toldBy(name) !== undefined).sort()).toEqual([
      ...['abort', 'apply-stash', 'branch-from-stash', 'check-out-commit'],
      ...['cherry-pick', 'continue', 'drop-commit', 'merge', 'pull'],
      ...['push-stash', 'rebase', 'revert', 'switch-branch'],
      'track-branch',
    ]);
    expect(toldBy('switch-branch')).toBe(
      'Not saved in this repository, so git does not see it: “src/a.ts”. Saved afterwards, it takes the place of anything this writes there',
    );
  });

  it('is told of a new branch and a reset only in the way that changes files', () => {
    expect(toldBy('create-branch', ['Switch to it'])).toBeDefined();
    const question = {
      ...{ title: '', changes: [], options: [] },
      action: '',
    };
    const modes = ['soft', 'mixed', 'hard'] as const;
    const told = modes.map((mode) => {
      const input = { commit: idAt(1), mode };
      const about = { operation: 'reset', input, choice: {} } as const;
      return withUnsaved(question, { ...about, unsaved: UNSAVED }).changes;
    });
    expect(told.map(({ length }) => length)).toEqual([0, 0, 1]);
  });

  it('is asked about again when another file has some', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('push-stash');
    answer('push-stash', {}, { unsaved: UNSAVED });
    asked[0]?.agree([], 'Later');
    answer('push-stash', {}, { unsaved: [...UNSAVED, 'b.ts'] });
    expect([asked.length, last()?.kind]).toEqual([2, 'preview']);
  });

  it('is told again in the second question of an operation, whose facts have changed', () => {
    const { answer, asked, start } = operatingFixture();
    start('push-stash');
    answer('push-stash', {}, { unsaved: UNSAVED });
    asked[0]?.agree([], 'Later');
    const changes = { changed: 9, untracked: 0, conflicted: 0 };
    answer('push-stash', { changes }, { unsaved: UNSAVED });
    expect(asked).toHaveLength(2);
    expect(asked[1]?.question.changes.join()).toContain('src/a.ts');
  });

  it('has a switch ask, which else is done without a question', () => {
    const { answer, asked, last, start } = operatingFixture();
    start('switch-branch');
    answer('switch-branch', SAFE, { unsaved: UNSAVED });
    expect([asked.length, last()?.kind]).toEqual([1, 'preview']);
    asked[0]?.agree();
    expect(last()?.kind).toBe('run');
    start('switch-branch');
    answer('switch-branch', SAFE);
    expect([asked.length, last()?.kind]).toEqual([1, 'run']);
  });
});
