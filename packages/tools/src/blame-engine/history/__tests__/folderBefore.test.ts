// filid:contract AC-history-folder-before
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { ofVersion } from '#tools/__tests__/helpers/ofVersion';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { listFileHistory } from '../lib/listFileHistory';

const NAME = 'name';

describe.each([
  ['the installed git', testRunner],
  ['a git before 2.56', () => ofVersion(testRunner(), '2.50.0')],
])('the history of a file whose name was a folder, with %s', (_, runner) => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const commit = (summary: string, files: Readonly<Record<string, string>>) => {
    for (const [name, content] of Object.entries(files)) {
      repository.write(name, content);
    }
    repository.commit(summary);
  };
  const remove = () => repository.run(['rm', '-rq', NAME]);
  /** The summary of each commit, and the path of the file in it and before it. */
  const list = async () => {
    const [wt, head] = [repository.worktree(), repository.head()];
    const listed = await listFileHistory(
      ...([runner(), wt, head, Buffer.from(NAME), 200] as const),
    );
    return (
      listed.ok &&
      listed.value.entries.map(({ summary, path, previous }) => [
        ...[summary, path, previous?.path],
      ])
    );
  };

  it('has every commit, and no path where only the folder changed', async () => {
    repository = TestRepository.create();
    commit('Add', { [NAME]: '1\n2\n3\n' });
    remove();
    commit('Folder', { [`${NAME}/a`]: 'x\ny\n', [`${NAME}/b`]: 'q\n' });
    commit('In the folder', { [`${NAME}/a`]: 'x\nz\n' });
    remove();
    commit('File', { [NAME]: '4\n5\n6\n' });
    commit('Edit', { [NAME]: '4\n5\n7\n' });
    expect(await list()).toEqual([
      ['Edit', NAME, NAME],
      ['File', NAME, undefined],
      ['In the folder', undefined, undefined],
      ['Folder', undefined, NAME],
      ['Add', NAME, undefined],
    ]);
  });

  it('follows a file that came out of the folder', async () => {
    repository = TestRepository.create();
    const [deep, beside] = [`${NAME}/deep`, `${NAME}/a`];
    commit('Folder', { [beside]: 'q\n', [deep]: '1\n2\n3\n' });
    repository.run(['mv', deep, 'moved']);
    remove();
    repository.run(['mv', 'moved', NAME]);
    repository.commit('Out of the folder');
    commit('Edit', { [NAME]: '1\n2\n4\n' });
    expect(await list()).toEqual([
      ['Edit', NAME, NAME],
      ['Out of the folder', NAME, deep],
      ['Folder', deep, undefined],
    ]);
  });
});
