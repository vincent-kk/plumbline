import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { fileText } from './fileText';
import { numberedLines } from './numberedLines';

/** The base history of the hostile suites. */
export interface BaseRepository {
  readonly repository: TestRepository;
  /** Commit ids c1 to c5: F and U added, then F edited at lines 5, 20 and 30, U at line 7. */
  readonly commits: {
    c1: string;
    c2: string;
    c3: string;
    c4: string;
    c5: string;
  };
}

/** Edits of F at c5, by line number; later commits add to these. */
export const F_EDITS: Readonly<Record<number, string>> = {
  5: 'c2 5',
  20: 'c4 20',
  30: 'c5 30',
};

/**
 * Builds the five-commit history the hostile suites start from.
 *
 * @returns The repository, which the caller disposes, and its commit ids.
 */
export function baseRepository(): BaseRepository {
  const repository = TestRepository.create();
  const f = numberedLines();
  const u = numberedLines('u');
  repository.write('F', fileText(f));
  repository.write('U', fileText(u));
  const c1 = repository.commit('c1 add F U');
  repository.write('F', fileText(f, { 5: 'c2 5' }));
  const c2 = repository.commit('c2 edit F 5');
  repository.write('U', fileText(u, { 7: 'c3 7' }));
  const c3 = repository.commit('c3 edit U 7');
  repository.write('F', fileText(f, { 5: 'c2 5', 20: 'c4 20' }));
  const c4 = repository.commit('c4 edit F 20');
  repository.write('F', fileText(f, F_EDITS));
  const c5 = repository.commit('c5 edit F 30');
  return { repository, commits: { c1, c2, c3, c4, c5 } };
}
