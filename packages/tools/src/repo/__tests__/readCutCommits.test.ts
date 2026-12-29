// filid:contract AC-repo-cut-commits
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readCutCommits } from '../lib/shallow/readCutCommits';

let repository: TestRepository;
beforeEach(() => {
  repository = TestRepository.create();
  repository.write('a.txt', '1');
  repository.commit('One');
  repository.write('a.txt', '2');
  repository.commit('Two');
});
afterEach(() => repository.dispose());

const cutOf = async ({ root }: TestRepository, linked?: string) => {
  const commonDir = path.join(root, '.git');
  const gitDir = linked ? path.join(commonDir, 'worktrees', linked) : commonDir;
  const wt = { root, gitDir, commonDir, partialClone: false };
  return [...(await readCutCommits(wt))];
};

it('gives the commits at which a shallow clone ends', async () => {
  const address = `file://${repository.root}`;
  const target = repository.sibling('shallow');
  repository.run(['clone', '-q', '--depth=1', address, target]);
  const shallow = repository.adopt('shallow');
  expect(await cutOf(shallow)).toEqual([repository.head()]);
  // All worktrees share where the history ends.
  shallow.run(['worktree', 'add', '-q', repository.sibling('w')]);
  expect(await cutOf(shallow, 'w')).toEqual([repository.head()]);
});

it('gives none for a whole repository', async () => {
  expect(await cutOf(repository)).toEqual([]);
});
