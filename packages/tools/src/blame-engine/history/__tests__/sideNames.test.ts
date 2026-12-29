// Runs with whichever git is first on the path. `log --follow` of git before 2.56 keeps one name for all sides of a
// history, and leaves out what the other side of a merge did to the file under its former name. `followEachSide` adds that.
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { listFileHistory } from '../lib/listFileHistory';

const LINES = Array.from({ length: 40 }, (_, at) => `line ${at + 1}`);
const textWith = (at: number, line: string) =>
  `${LINES.with(at - 1, line).join('\n')}\n`;

describe('the history of a file that one side of a merge renamed', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const summaries = async () => {
    const history = await listFileHistory(
      testRunner(),
      repository.worktree(),
      repository.head(),
      Uint8Array.from(Buffer.from('new.txt')),
      200,
    );
    return history.ok && history.value.entries.map(({ summary }) => summary);
  };
  const merge = (name: string) => {
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '-m', 'Merge', name]);
  };

  it('has what a branch did under the old name after main renamed it', async () => {
    repository = TestRepository.create();
    repository.write('old.txt', textWith(1, 'line 1'));
    repository.commit('Add');
    repository.run(['switch', '-q', '-c', 'feature']);
    repository.run(['switch', '-q', 'main']);
    repository.run(['mv', 'old.txt', 'new.txt']);
    repository.commit('Rename on main');
    repository.run(['switch', '-q', 'feature']);
    repository.write('old.txt', textWith(35, 'changed'));
    repository.commit('Edit on the branch');
    repository.run(['switch', '-q', 'main']);
    merge('feature');
    expect(await summaries()).toEqual([
      'Edit on the branch',
      'Rename on main',
      'Add',
    ]);
  });

  it('has what main did under the old name after a branch renamed it', async () => {
    repository = TestRepository.create();
    repository.write('old.txt', textWith(1, 'line 1'));
    repository.commit('Add');
    repository.run(['switch', '-q', '-c', 'feature']);
    repository.run(['mv', 'old.txt', 'new.txt']);
    repository.commit('Rename on the branch');
    repository.run(['switch', '-q', 'main']);
    repository.write('old.txt', textWith(35, 'changed'));
    repository.commit('Edit on main');
    merge('feature');
    expect(await summaries()).toEqual([
      'Edit on main',
      'Rename on the branch',
      'Add',
    ]);
  });
});
