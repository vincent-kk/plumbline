import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import type { EventSubject } from './hostileEvents';

/**
 * @param oldLines - Content of the first commit.
 * @param newLines - Content of the second commit.
 */
export function twoVersionSubject(
  oldLines: readonly string[],
  newLines: readonly string[],
): EventSubject {
  const repository = TestRepository.create();
  repository.write('X', `${oldLines.join('\n')}\n`);
  repository.commit('c1 old');
  repository.write('X', `${newLines.join('\n')}\n`);
  repository.commit('c2 new');
  return { repository, file: 'X', dispose: () => repository.dispose() };
}
