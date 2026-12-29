// filid:contract AC-graph-data-unreadable
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { GitRunner } from '@plumbline/tools/git';
import { chooseRefs } from '../lib/refs/chooseRefs';
import { readGraphRefs } from '../lib/refs/readGraphRefs';

describe('references that cannot be read', () => {
  let repository: TestRepository;
  afterEach(() => repository.dispose());

  const setUp = (options: { refFormat?: 'reftable' } = {}) => {
    repository = TestRepository.create(options);
    repository.write('a.txt', '1');
    return repository.commit('One');
  };
  /** Makes a commit that only the given references lead to, one by a tag, and removes it. */
  const lose = (...refs: string[]) => {
    const tree = repository.text(['rev-parse', 'HEAD^{tree}']);
    const lost = repository.text(['commit-tree', tree, '-m', refs.join()]);
    const isNoted = (ref: string) => ref.endsWith('-noted');
    refs
      .filter(isNoted)
      .forEach((ref) =>
        repository.run(['tag', '-a', '-m', 'N', path.basename(ref), lost]),
      );
    // In one call, since there can be a thousand.
    const updates = refs
      .filter((ref) => !isNoted(ref))
      .map((ref) => `update ${ref} ${lost}\n`);
    repository.run(['update-ref', '--stdin'], { input: updates.join('') });
    const file = path.join(lost.slice(0, 2), lost.slice(2));
    fs.rmSync(path.join(repository.root, '.git/objects', file));
  };
  const write = (ref: string, text: string) =>
    repository.write(path.join('.git', ref), text);
  const read = async (from = testRunner()) => {
    const { runner, calls } = countingRunner(from);
    const refs = await readGraphRefs(runner, repository.worktree());
    const lists = calls.filter(([, name]) => name === 'for-each-ref').length;
    return refs.ok ? { ...refs.value, lists } : refs.error;
  };

  it.each([{}, { refFormat: 'reftable' }] as const)(
    'because their commit is missing are named, and the others are read, in %j',
    async (options) => {
      const one = setUp(options);
      repository.run(['branch', 'whole']);
      repository.run(['tag', 'kept']);
      lose('refs/remotes/o/a', 'refs/heads/b');
      lose('refs/tags/c', 'refs/tags/c-noted');
      lose('refs/stash');
      expect(await read()).toMatchObject({
        head: { kind: 'branch', name: 'main', commit: one },
        branches: [{ name: 'main' }, { name: 'whole' }],
        ...{
          remoteBranches: [],
          tags: [{ name: 'kept' }],
          stashes: [],
          lists: 3,
        },
        unreadable: [
          ...['refs/heads/b', 'refs/remotes/o/a', 'refs/stash', 'refs/tags/c'],
          'refs/tags/c-noted',
        ],
      });
    },
  );

  it.each([
    { kind: 'killed', signal: 'SIGTRAP' },
    // What Windows gives a program that crashed.
    { kind: 'exit', code: 3_221_226_505, stderr: '' },
  ] as const)(
    'are named also when git crashes and gives no message, as %j',
    async (error) => {
      setUp();
      lose('refs/stash');
      const inner = testRunner();
      let isFirst = true;
      // As git 2.56.1 does over some fields of such a stash.
      const crashing: GitRunner = {
        ...inner,
        run: async (wt, args, options) => {
          const wasFirst = isFirst;
          isFirst = false;
          return wasFirst ? { ok: false, error } : inner.run(wt, args, options);
        },
      };
      expect(await read(crashing)).toMatchObject({
        ...{ branches: [{ name: 'main' }], unreadable: ['refs/stash'] },
      });
    },
  );

  it('because their file holds no commit are named, and nothing else that lies there', async () => {
    setUp();
    write('refs/heads/deep/empty', '');
    write('refs/remotes/o/torn', '\0\0\0');
    write('refs/heads/new.lock', '');
    write('refs/heads/.DS_Store', 'x');
    write('refs/remotes/o/HEAD', 'ref: refs/remotes/o/gone\n');
    write('refs/notes/x', '');
    repository.run(['pack-refs', '--all'], { allowFail: true });
    expect(await read()).toMatchObject({
      branches: [{ name: 'main' }],
      ...{ unreadable: ['refs/heads/deep/empty', 'refs/remotes/o/torn'] },
      lists: 1,
    });
  });

  it.each<[string, 'reftable' | undefined, () => void]>([
    ['its commit is missing', undefined, () => lose('refs/heads/main')],
    ['it is missing in a table', 'reftable', () => lose('refs/heads/main')],
    ['its file is empty', undefined, () => write('refs/heads/main', '')],
  ])(
    'leave the name of the present branch when %s',
    async (_, refFormat, breakIt) => {
      setUp({ refFormat });
      repository.run(['branch', 'whole']);
      breakIt();
      expect(await read()).toMatchObject({
        head: { kind: 'unborn', name: 'main' },
        branches: [{ name: 'whole' }],
        unreadable: ['refs/heads/main'],
      });
    },
  );

  it.each([{}, { refFormat: 'reftable' }] as const)(
    'hold HEAD when it is on no branch and its commit is missing, in %j',
    async (options) => {
      const one = setUp(options);
      const root = repository.sibling('linked');
      repository.run(['worktree', 'add', '-q', '--detach', root]);
      const linked = repository.adopt('linked');
      const words = ['commit', '-q', '--allow-empty', '-m', 'Lost'];
      linked.run(words);
      const lost = linked.head();
      const file = path.join(lost.slice(0, 2), lost.slice(2));
      fs.rmSync(path.join(repository.root, '.git/objects', file));
      const gitDir = linked.text(['rev-parse', '--absolute-git-dir']);
      const worktree = { ...repository.worktree(), root, gitDir };
      const refs = await readGraphRefs(testRunner(), worktree);
      expect(refs).toMatchObject({
        value: {
          head: { kind: 'detached', commit: lost },
          ...{ branches: [{ name: 'main' }], unreadable: ['HEAD'] },
        },
      });
      // The rows begin without it.
      const chosen = refs.ok && chooseRefs(refs.value, {}, 0);
      expect(chosen && chosen.starts).toEqual([one]);
    },
  );

  it('are the branch of the worktree that is asked, and not of another', async () => {
    setUp();
    const root = repository.sibling('linked');
    repository.run(['worktree', 'add', '-q', '-b', 'there', root]);
    const linked = repository.adopt('linked');
    const gitDir = linked.text(['rev-parse', '--absolute-git-dir']);
    write('refs/heads/there', '');
    const worktree = { ...repository.worktree(), root, gitDir };
    expect(await readGraphRefs(testRunner(), worktree)).toMatchObject({
      value: { head: { kind: 'unborn', name: 'there' } },
    });
  });

  it('are entries of the stash, and the others keep their places', async () => {
    setUp();
    const [, lost = ''] = ['a', 'b', 'c'].map((text) => {
      repository.write('a.txt', text);
      repository.run(['stash', 'push', '-q', '-m', text]);
      return repository.text(['rev-parse', 'refs/stash']);
    });
    const file = path.join(lost.slice(0, 2), lost.slice(2));
    fs.rmSync(path.join(repository.root, '.git/objects', file));
    expect(await read()).toMatchObject({
      stashes: [{ name: 'stash@{0}' }, { name: 'stash@{2}' }],
      unreadable: ['stash@{1}'],
    });
    write('refs/stash', '');
    expect(await read()).toMatchObject({
      ...{ stashes: [], unreadable: ['refs/stash'] },
    });
  });

  it('are not tags of files that a partial clone has not fetched', async () => {
    setUp();
    const blob = repository.text(['rev-parse', 'HEAD:a.txt']);
    const from = `file://${repository.root}`;
    const root = repository.sibling('partial');
    repository.run(['config', 'uploadpack.allowFilter', 'true']);
    const words = ['clone', '-q', '-n', '--filter=blob:none', from, root];
    repository.run(words);
    const partial = repository.adopt('partial');
    // git itself would fetch the file for the tag.
    partial.write('.git/refs/tags/file', `${blob}\n`);
    const worktree = { ...partial.worktree(), partialClone: true };
    const refs = await readGraphRefs(testRunner(), worktree);
    expect(refs).toMatchObject({
      value: { tags: [], unreadable: [], branches: [{ name: 'main' }] },
    });
  });

  it('are none in a repository without a commit', async () => {
    repository = TestRepository.create();
    expect(await read()).toMatchObject({
      ...{ head: { kind: 'unborn', name: 'main' }, unreadable: [] },
    });
  });

  it('make the read fail when there are very many, and say which', async () => {
    setUp();
    const most = Array.from({ length: 1000 }, (_, at) => `refs/heads/l-${at}`);
    lose(...most);
    expect(await read()).toMatchObject({ unreadable: most.toSorted() });
    lose('refs/heads/a-more');
    expect(await read()).toMatchObject({
      kind: 'fatal',
      stderr: 'the commits of refs/heads/a-more and 1000 others are missing',
    });
  });

  it('are not looked for when git failed for another reason', async () => {
    setUp();
    fs.writeFileSync(path.join(repository.root, '.git/config'), '[broken');
    expect(await read()).toMatchObject({
      ...{ kind: 'fatal', stderr: expect.stringContaining('config') },
    });
  });

  it('are looked for in the background, until the read is ended', async () => {
    setUp();
    lose('refs/heads/lost');
    const inner = testRunner();
    const asked: [unknown, unknown][] = [];
    const runner: GitRunner = {
      ...inner,
      run: (wt, args, options) => {
        asked.push([options?.background, options?.signal]);
        return inner.run(wt, args, options);
      },
    };
    const { signal } = new AbortController();
    await readGraphRefs(runner, repository.worktree(), signal);
    expect(asked.length).toBeGreaterThan(3);
    expect(asked).toEqual(asked.map(() => [true, signal]));
  });
});
