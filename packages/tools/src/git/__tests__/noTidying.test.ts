// filid:contract AC-git-no-tidying
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addManyPacks } from '#tools/__tests__/helpers/addManyPacks';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';

describe('a command that fetches by itself in a partial clone with many packs', () => {
  let server: TestRepository;
  let clone: TestRepository;
  beforeEach(() => {
    server = TestRepository.create();
    server.write('a.txt', 'one\n');
    server.commit('One');
    server.write('a.txt', 'one\ntwo\n');
    server.commit('Two');
    server.run(['config', 'uploadpack.allowFilter', 'true']);
    server.run([
      ...['clone', '-q', '--no-checkout', '--filter=blob:none'],
      ...[`file://${server.root}`, server.sibling('clone')],
    ]);
    clone = server.adopt('clone');
  });
  afterEach(() => server.dispose());

  it.each([
    [['diff', '--numstat', 'HEAD~1', 'HEAD']],
    [['blame', '--porcelain', 'HEAD', '--', 'a.txt']],
    [['cat-file', 'blob', 'HEAD:a.txt']],
  ])('leaves the repository as it is: %j', async (args) => {
    const look = addManyPacks(clone);
    const ran = await testRunner().run({ root: clone.root }, args);
    expect(ran.ok).toBe(true);
    expect(look()).toEqual({ lost: 0, isFetched: true, hasGraph: false });
  });
});
