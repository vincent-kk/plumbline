import * as fs from 'node:fs';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';

/**
 * Makes a repository with a commit, whose writes no watch of it can hear. The system tells of a write by the path of that
 * time, late and in any order, so nothing that is seen would say that it was the last one. The folder is moved for that,
 * and the late ones are of another path.
 * @param options.isLinked - Whether it has a second worktree, whose folder is its sibling `linked`.
 * @param prepare - Does more in it before it is moved.
 */
export function seedUnheard(
  options: { refFormat?: 'reftable'; isLinked?: boolean } = {},
  prepare: (repository: TestRepository) => void = () => undefined,
): TestRepository {
  const { isLinked = false, ...form } = options;
  const made = TestRepository.create(form);
  made.write('a.txt', 'a\n');
  made.commit('seed');
  if (isLinked) {
    made.run(['worktree', 'add', '-q', made.sibling('linked')]);
  }
  prepare(made);
  fs.renameSync(made.root, made.sibling('moved'));
  const moved = made.adopt('moved');
  if (isLinked) {
    moved.run(['worktree', 'repair']);
  }
  return moved;
}
