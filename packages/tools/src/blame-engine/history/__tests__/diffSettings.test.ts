// filid:contract AC-history-settings
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readCommitFiles } from '../lib/readCommitFiles';
import { readCommitPatch } from '../lib/readCommitPatch';

describe('settings of the user that would change a diff', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  const read = async (commit: string, key: string, value: string) => {
    repository.run(['config', key, value]);
    const wt = repository.worktree();
    const both = [
      await readCommitFiles(testRunner(), wt, commit, 100),
      await readCommitPatch(testRunner(), wt, commit, 1 << 20),
    ] as const;
    const [files, patch] = both;
    if (!files.ok || !patch.ok) {
      throw new Error('git failed');
    }
    return { files: files.value.files, patch: patch.value.text };
  };
  /** Commits a submodule at a commit that is not here. */
  const submoduleAt = (digit: string) => {
    const entry = `160000,${digit.repeat(40)},module`;
    repository.run(['update-index', '--add', '--cacheinfo', entry]);
    repository.run(['commit', '-q', '-m', `Module at ${digit}`]);
    return repository.head();
  };

  it.each([
    ['diff.ignoreSubmodules', 'all'],
    ['diff.submodule', 'log'],
  ])('keep a submodule as its two commits with %s=%s', async (key, value) => {
    submoduleAt('1');
    const { files, patch } = await read(submoduleAt('2'), key, value);
    expect(files).toMatchObject([
      { path: 'module', oldId: '1'.repeat(40), newId: '2'.repeat(40) },
    ]);
    expect(patch).toContain(`+Subproject commit ${'2'.repeat(40)}`);
  });

  it('keep the renames of files that were edited too with diff.renameLimit=1', async () => {
    const names = ['a', 'b', 'c', 'd'];
    const text = (name: string) =>
      Array.from({ length: 20 }, (_, at) => `${name} ${at}\n`).join('');
    names.forEach((name) => repository.write(`old/${name}`, text(name)));
    repository.commit('Before');
    names.forEach((name) => {
      repository.run(['rm', '-q', `old/${name}`]);
      // Another name, since files of one name are paired without the limit.
      repository.write(`new/${name}${name}`, `${text(name)}more\n`);
    });
    const commit = repository.commit('After');
    const { files } = await read(commit, 'diff.renameLimit', '1');
    expect(files.map(({ status }) => status)).toEqual(
      names.map(() => 'renamed'),
    );
  });

  it('keep the counts of lines with diff.algorithm=patience', async () => {
    const lines = (letters: string) => `${[...letters].join('\n')}\n`;
    repository.write('a.txt', lines('cybbzxy'));
    repository.commit('Before');
    repository.write('a.txt', lines('yxxzbb'));
    const commit = repository.commit('After');
    const { files } = await read(commit, 'diff.algorithm', 'patience');
    // The other way of comparing gives 4 and 5.
    expect(files).toMatchObject([{ additions: 3, deletions: 4 }]);
  });
});
