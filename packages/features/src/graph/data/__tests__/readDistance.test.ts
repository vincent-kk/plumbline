// filid:contract AC-graph-data-distance
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readDistance } from '../lib/refs/readDistance';

const UPSTREAM = 'refs/remotes/origin/main';

describe('how far a branch is from the one it follows', () => {
  let repository: TestRepository;
  let clone: TestRepository;
  const commit = (at: TestRepository, title: string) => {
    at.write('a.txt', `${title}\n`);
    return at.commit(title);
  };
  beforeEach(() => {
    repository = TestRepository.create();
    ['One', 'Two', 'Three'].forEach((title) => commit(repository, title));
    const target = repository.sibling('shallow');
    repository.run([
      ...['clone', '-q', '--depth=2', '-b', 'main'],
      ...[`file://${repository.root}`, target],
    ]);
    clone = repository.adopt('shallow');
  });
  afterEach(() => repository.dispose());
  const read = () =>
    readDistance(testRunner(), clone.worktree(), clone.head(), UPSTREAM);

  it('is counted in a shallow clone that has what they have in common', async () => {
    commit(clone, 'Mine');
    commit(repository, 'Theirs');
    commit(repository, 'Theirs too');
    clone.run(['fetch', '-q', 'origin']);
    expect(await read()).toEqual({ ahead: 1, behind: 2 });
  });

  it('is not told while the end of the clone can make it wrong', async () => {
    commit(repository, 'Theirs');
    clone.run(['fetch', '-q', '--depth=1', 'origin']);
    expect(await read()).toBeUndefined();
    clone.run(['fetch', '-q', '--unshallow', 'origin']);
    expect(await read()).toEqual({ ahead: 0, behind: 1 });
  });

  it('is not told when only one side can be wrong, whichever it is', async () => {
    // An older branch is merged there, whose commits this one can have behind the end.
    repository.run(['checkout', '-q', '-b', 'old', 'main~2']);
    repository.write('old.txt', '1');
    repository.commit('Old');
    repository.run(['checkout', '-q', 'main']);
    repository.tick();
    repository.run(['merge', '-q', '--no-ff', '--no-edit', 'old']);
    commit(clone, 'Mine');
    clone.run(['fetch', '-q', 'origin']);
    expect(await read()).toBeUndefined();
    const mine = clone.head();
    clone.run(['checkout', '-q', '--detach', 'origin/main']);
    clone.run(['update-ref', UPSTREAM, mine]);
    expect(await read()).toBeUndefined();
  });

  it('is not told when there is nothing to count to', async () => {
    clone.run(['update-ref', '-d', UPSTREAM]);
    expect(await read()).toBeUndefined();
  });
});
