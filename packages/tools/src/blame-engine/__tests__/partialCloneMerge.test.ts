// filid:contract AC-blame-fetch-merge
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { bytes, countedEngine } from './helpers/blameFixture';
import {
  editRepeatedly,
  numbered,
  partialCloneFixture,
} from './helpers/partialCloneFixture';

/** A branch adds `old/n.txt` and edits it, while main moves the folder to `new/`. */
function moveFolderAgainstBranch(source: TestRepository, edits: number): void {
  source.write('old/there.txt', numbered({ 1: 'there from the start' }));
  source.commit('Seed the folder');
  source.run(['checkout', '-q', '-b', 'adding']);
  editRepeatedly(source, 'old/n.txt', edits);
  source.run(['checkout', '-q', 'main']);
  source.run(['mv', 'old', 'new']);
  source.commit('Move the folder');
}

describe('fetching what a merge renamed', () => {
  let fixture: ReturnType<typeof partialCloneFixture>;
  afterEach(() => fixture?.dispose());

  /** Fetches and blames `file` in a `blob:none` clone; returns the fetches it took. */
  const fetchesFor = async (file: string) => {
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const before = fixture.promisorPacks(clone);
    const answer = await countedEngine().engine.fetchAndBlame(
      wt,
      bytes(file),
      clone.head(),
    );
    expect(answer.ok && answer.value.blame).toEqual(
      await fixture.fullTable(file),
    );
    return fixture.promisorPacks(clone) - before;
  };

  it.each([[1], [3], [6]])(
    'follows a file edited %i times that the merge moved with its folder',
    async (edits) => {
      fixture = partialCloneFixture((source) => {
        moveFolderAgainstBranch(source, edits);
        source.run([
          ...['-c', 'merge.directoryRenames=true', 'merge', '-q', '--no-ff'],
          ...['-m', 'Merge and move', 'adding'],
        ]);
      });
      expect(await fetchesFor('new/n.txt')).toBeLessThanOrEqual(2);
    },
  );

  it.each([[1], [3], [6]])(
    'follows a file edited %i times that the merge renamed and edited by hand',
    async (edits) => {
      fixture = partialCloneFixture((source) => {
        moveFolderAgainstBranch(source, edits);
        source.run([
          ...['-c', 'merge.directoryRenames=false', 'merge', '-q'],
          ...['--no-ff', '--no-commit', 'adding'],
        ]);
        source.run(['mv', 'old/n.txt', 'new/n.txt']);
        const file = path.join(source.root, 'new/n.txt');
        const text = fs.readFileSync(file, 'utf8');
        source.write('new/n.txt', text.replace('line 10', 'by hand'));
        source.commit('Merge, rename and edit');
      });
      expect(await fetchesFor('new/n.txt')).toBeLessThanOrEqual(2);
    },
  );

  it('fetches the edits of the old name on the other side of a merge at once', async () => {
    fixture = partialCloneFixture((source) => {
      source.write('there.txt', numbered());
      source.commit('Seed there.txt');
      source.run(['checkout', '-q', '-b', 'renaming']);
      source.run(['mv', 'there.txt', 'here.txt']);
      source.write('here.txt', numbered({ 10: 'edited in the rename' }));
      source.commit('Rename with an edit');
      source.run(['checkout', '-q', 'main']);
      const lines: Record<number, string> = {};
      for (const line of [1, 2, 3, 4]) {
        lines[line] = `edit on main ${line}`;
        source.write('there.txt', numbered(lines));
        source.commit(`Edit line ${line}`);
      }
      source.run(['merge', '-q', '--no-ff', '-m', 'Merge', 'renaming']);
    });
    const { clone, wt } = fixture.clone('partial', 'blob:none');
    const before = fixture.promisorPacks(clone);
    const answer = await countedEngine().engine.fetchAndBlame(
      wt,
      bytes('here.txt'),
      clone.head(),
    );
    expect(answer.ok && answer.value.blame).toEqual(
      await fixture.fullTable('here.txt'),
    );
    expect(fixture.promisorPacks(clone) - before).toBeLessThanOrEqual(3);
  });
});
