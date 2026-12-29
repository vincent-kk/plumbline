// filid:contract AC-history-file-partial
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#tools/__tests__/helpers/countingRunner';
import { ofVersion } from '#tools/__tests__/helpers/ofVersion';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { listFileHistory } from '../lib/listFileHistory';

describe('the history of a file in a clone that lacks contents', () => {
  let server: TestRepository;
  beforeEach(() => (server = TestRepository.create()));
  afterEach(() => server.dispose());

  const lines = (last: string) => `${'line\n'.repeat(20)}${last}\n`;
  /** Clones the repository without contents but those of its newest commit. */
  const cloned = () => {
    server.run(['config', 'uploadpack.allowFilter', 'true']);
    const words = ['--no-local', '--filter=blob:none', `file://${server.root}`];
    server.run(['clone', '-q', ...words, server.sibling('clone')]);
    const wt = { ...server.adopt('clone').worktree(), partialClone: true };
    const { calls, runner } = countingRunner(ofVersion(testRunner(), '2.56.0'));
    const list = async (name: string, background: boolean, limit = 9) => {
      const listed = await listFileHistory(
        ...([runner, wt, server.head(), Buffer.from(name), limit] as const),
        { background },
      );
      return listed.ok
        ? listed.value.entries.map(({ mayBeRenamed, previous, summary }) =>
            [summary, previous?.path, mayBeRenamed && 'or renamed']
              .filter(Boolean)
              .join(', '),
          )
        : listed.error.kind;
    };
    const packs = () => fs.readdirSync(path.join(wt.gitDir, 'objects/pack'));
    return { calls, list, packs };
  };

  it('is told as far as it is known, and whole when git may fetch', async () => {
    server.write('first.txt', lines('1'));
    server.commit('Add');
    server.run(['mv', 'first.txt', 'second.txt']);
    server.write('second.txt', lines('2'));
    server.commit('Rename and change');
    server.run(['mv', 'second.txt', 'third.txt']);
    server.commit('Rename');
    server.write('third.txt', lines('3'));
    server.commit('Change');
    const { calls, list, packs } = cloned();
    const before = packs();
    const newest = ['Change, third.txt', 'Rename, second.txt'];
    expect(await list('third.txt', true)).toEqual([
      ...newest,
      'Rename and change, or renamed',
    ]);
    expect(packs()).toEqual(before);
    expect(calls).toHaveLength(2);
    // What is cut away needs no fetch.
    expect(await list('third.txt', true, 2)).toEqual(newest);
    expect(await list('third.txt', false)).toEqual([
      ...newest,
      'Rename and change, first.txt',
      'Add',
    ]);
    // All that it needs is here now.
    expect(await list('third.txt', true)).toContain('Add');
  });

  it('may not go on before the first commit of all', async () => {
    server.write('gone.txt', 'nothing like it\n');
    server.write('a.txt', lines('1'));
    server.commit('Add');
    server.run(['rm', '-q', 'a.txt']);
    server.commit('Delete');
    server.run(['rm', '-q', 'gone.txt']);
    server.write('a.txt', lines('2'));
    server.commit('Add again');
    server.write('a.txt', lines('3'));
    server.commit('Change');
    const { list } = cloned();
    expect(await list('a.txt', true)).toEqual([
      'Change, a.txt',
      'Add again, or renamed',
      'Delete, a.txt',
      'Add',
    ]);
    expect((await list('a.txt', false)).slice(0, 2)).toEqual([
      ...['Change, a.txt', 'Add again'],
    ]);
  });

  it('is asked for once when git fails for another reason', async () => {
    server.write('a.txt', 'a\n');
    server.commit('Add');
    const { calls, runner } = countingRunner();
    const wt = server.worktree();
    const listed = await listFileHistory(
      ...([runner, wt, 'f'.repeat(40), Buffer.from('a.txt'), 9] as const),
      { background: true },
    );
    expect(listed.ok).toBe(false);
    expect(calls).toHaveLength(1);
  });
});
