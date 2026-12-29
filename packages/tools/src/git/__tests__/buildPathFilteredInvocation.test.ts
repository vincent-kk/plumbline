// filid:contract AC-git-path-filter
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PINNED_PREFIX } from '../constants/pinnedInvocation';
import { buildPathFilteredInvocation } from '../lib/pathFilter/buildPathFilteredInvocation';
import { createGitRunner } from '../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';

const LITERAL_FREE_PREFIX = PINNED_PREFIX.filter(
  (option) => option !== '--literal-pathspecs',
);

describe('buildPathFilteredInvocation', () => {
  it('gives every unprefixed path explicit glob magic after --', () => {
    expect(
      buildPathFilteredInvocation(
        ['diff', '--name-only', '-z', 'A', 'B'],
        { include: ['**/*.ts', 'src'], exclude: ['**/*.md'] },
        {},
      ),
    ).toEqual([
      ...LITERAL_FREE_PREFIX,
      '-c',
      'diff.autoRefreshIndex=false',
      'diff',
      '--name-only',
      '-z',
      'A',
      'B',
      '--',
      ':(glob)**/*.ts',
      ':(glob)src',
      ':(exclude,glob)**/*.md',
    ]);
  });

  it('drops only --literal-pathspecs from G and keeps background and log pins', () => {
    const argv = buildPathFilteredInvocation(
      ['log', '--format='],
      { include: [], exclude: ['x'] },
      { background: true },
    );
    expect(argv).toEqual([
      '--no-lazy-fetch',
      ...LITERAL_FREE_PREFIX,
      '-c',
      'log.showRoot=true',
      'log',
      '--format=',
      '--',
      ':(exclude,glob)x',
    ]);
    expect(LITERAL_FREE_PREFIX).toHaveLength(PINNED_PREFIX.length - 1);
  });

  it('wraps a rule that looks like magic, so user text cannot choose its own magic', () => {
    const argv = buildPathFilteredInvocation(
      ['diff', 'A', 'B'],
      { include: [':(literal)a*'], exclude: [] },
      {},
    );
    expect(argv.at(-1)).toBe(':(glob):(literal)a*');
  });

  it.each([
    [{ include: [''], exclude: [] }],
    [{ include: ['  '], exclude: [] }],
    [{ include: ['**/*.ts'], exclude: ['\t'] }],
  ])(
    'throws TypeError for an empty or blank rule, which would match every path: %j',
    (filter) => {
      expect(() =>
        buildPathFilteredInvocation(['diff', 'A', 'B'], filter, {}),
      ).toThrow(TypeError);
    },
  );

  it('throws TypeError when the arguments already contain --', () => {
    expect(() =>
      buildPathFilteredInvocation(
        ['diff', '--', 'a'],
        { include: [], exclude: [] },
        {},
      ),
    ).toThrow(TypeError);
  });
});

describe('path-filter calls on real git', () => {
  let repository: TestRepository;
  let before: string;
  let after: string;
  beforeAll(() => {
    repository = TestRepository.create();
    for (const file of ['a.md', 'sub/b.md', 'c.ts', 'sub/d.ts', 'e.txt']) {
      repository.write(file, 'one\n');
    }
    before = repository.commit('add files');
    for (const file of ['a.md', 'sub/b.md', 'c.ts', 'sub/d.ts']) {
      repository.write(file, 'two\n');
    }
    after = repository.commit('change a.md, sub/b.md, c.ts and sub/d.ts');
  });
  afterAll(() => repository.dispose());

  const names = (bytes: Uint8Array) =>
    Buffer.from(bytes).toString('utf8').split('\0').filter(Boolean).sort();
  const filter = { include: ['**/*.ts'], exclude: ['**/*.md'] };

  it('lists only c.ts and sub/d.ts for diff and for log', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    const wt = { root: repository.root };
    const diff = await runner.runPathFiltered(
      wt,
      [
        'diff',
        '--name-only',
        '-z',
        '--no-relative',
        '--no-renames',
        '--no-ext-diff',
        before,
        after,
      ],
      filter,
    );
    const log = await runner.runPathFiltered(
      wt,
      [
        'log',
        '--format=',
        '--name-only',
        '-z',
        '--no-relative',
        '--no-renames',
        '--no-ext-diff',
        '--diff-merges=separate',
        '--no-show-signature',
        `${before}..${after}`,
      ],
      filter,
    );
    expect(diff.ok && names(diff.value)).toEqual(['c.ts', 'sub/d.ts']);
    expect(log.ok && names(log.value)).toEqual(['c.ts', 'sub/d.ts']);
  });

  it('fails silently with exit 0 when the same globs go through G with --literal-pathspecs', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    const wt = { root: repository.root };
    const exclude = await runner.run(wt, [
      'diff',
      '--name-only',
      '-z',
      before,
      after,
      '--',
      ':(exclude,glob)**/*.md',
    ]);
    const include = await runner.run(wt, [
      'diff',
      '--name-only',
      '-z',
      before,
      after,
      '--',
      ':(glob)**/*.ts',
    ]);
    // Under --literal-pathspecs both rules are literal file names that match nothing.
    expect(exclude.ok && names(exclude.value)).toEqual([]);
    expect(include.ok && names(include.value)).toEqual([]);
  });
});
