// filid:contract AC-git-invocation
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PINNED_PREFIX } from '../constants/pinnedInvocation';
import { buildInvocation } from '../lib/invocation/buildInvocation';
import { createGitRunner } from '../lib/runner/createGitRunner';
import { isolatedEnvironment } from '#tools/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';

const BLAME_CONFIG = [
  '-c',
  'blame.markIgnoredLines=true',
  '-c',
  'blame.markUnblamableLines=true',
  '-c',
  'blame.showRoot=false',
  '-c',
  'blame.coloring=none',
];
const BLAME_FLAGS = [
  '--no-ignore-revs-file',
  '--diff-algorithm=myers',
  '--indent-heuristic',
  '--no-textconv',
];

describe('buildInvocation', () => {
  it('puts the pinned prefix G before a subcommand without pins', () => {
    expect(buildInvocation(['rev-list', '-1', 'HEAD', '--', 'F'], {})).toEqual([
      '--no-pager',
      '--no-replace-objects',
      '--literal-pathspecs',
      '-c',
      'core.quotePath=false',
      '-c',
      'core.precomposeUnicode=false',
      '-c',
      'i18n.logOutputEncoding=UTF-8',
      '-c',
      'color.ui=false',
      '-c',
      'core.fsmonitor=false',
      '-c',
      'log.showSignature=false',
      '-c',
      'maintenance.auto=false',
      '-c',
      'fetch.writeCommitGraph=false',
      'rev-list',
      '-1',
      'HEAD',
      '--',
      'F',
    ]);
  });

  it('puts --no-lazy-fetch right after git for a background call', () => {
    expect(
      buildInvocation(['rev-list', '-1', 'HEAD'], { background: true }),
    ).toEqual(['--no-lazy-fetch', ...PINNED_PREFIX, 'rev-list', '-1', 'HEAD']);
  });

  it('pins blame configuration before the subcommand and blame flags right after it', () => {
    expect(
      buildInvocation(
        ['blame', '--porcelain', '--ignore-revs-file', 'x', 'H', '--', 'F'],
        {},
      ),
    ).toEqual([
      ...PINNED_PREFIX,
      ...BLAME_CONFIG,
      'blame',
      ...BLAME_FLAGS,
      '--porcelain',
      '--ignore-revs-file',
      'x',
      'H',
      '--',
      'F',
    ]);
  });

  it('pins log.showRoot=true before every log', () => {
    expect(
      buildInvocation(['log', '--format=%H'], { background: true }),
    ).toEqual([
      '--no-lazy-fetch',
      ...PINNED_PREFIX,
      '-c',
      'log.showRoot=true',
      'log',
      '--format=%H',
    ]);
  });

  it.each([
    [['-c', 'core.pager=less', 'log']],
    [['--git-dir=/elsewhere', 'log']],
    [['']],
    [[]],
    [['log', 'a\u0000b']],
  ])(
    'throws TypeError for arguments that do not start with a subcommand or carry a NUL byte: %j',
    (args) => {
      expect(() => buildInvocation(args, {})).toThrow(TypeError);
    },
  );
});

describe('log.showRoot=true on a log that prints no diff', () => {
  let repository: TestRepository;
  beforeAll(() => {
    repository = TestRepository.create();
    repository.write('F', 'one\n');
    repository.commit('root commit');
    repository.write('F', 'two\n');
    repository.commit('second commit');
  });
  afterAll(() => repository.dispose());

  const identityFormat = [
    '--no-walk=unsorted',
    '--encoding=UTF-8',
    '--format=%H%x00%an%x00%at%x00%s',
  ];

  it('leaves the bytes of the author lookup unchanged', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    const commits = repository.text(['rev-list', 'HEAD']) + '\n';
    const args = ['log', ...identityFormat, '--stdin'];
    const pinned = await runner.run({ root: repository.root }, args, {
      stdin: Buffer.from(commits),
    });
    const withoutShowRoot = repository.run(
      buildInvocation(args, {}).map((value) =>
        value === 'log.showRoot=true' ? 'log.showRoot=false' : value,
      ),
      { input: commits },
    );
    expect(pinned.ok).toBe(true);
    expect(withoutShowRoot.code).toBe(0);
    expect(
      pinned.ok && Buffer.from(pinned.value).equals(withoutShowRoot.stdout),
    ).toBe(true);
  });

  it('does change a log that prints the root commit diff, so the pin is in effect', async () => {
    const runner = createGitRunner({
      environment: isolatedEnvironment(),
      processorCount: 2,
    });
    const args = ['log', '--format=%H', '--name-only'];
    const pinned = await runner.run({ root: repository.root }, args);
    const withoutShowRoot = repository.run(
      buildInvocation(args, {}).map((value) =>
        value === 'log.showRoot=true' ? 'log.showRoot=false' : value,
      ),
    );
    expect(pinned.ok).toBe(true);
    expect(withoutShowRoot.code).toBe(0);
    expect(
      pinned.ok && Buffer.from(pinned.value).equals(withoutShowRoot.stdout),
    ).toBe(false);
  });
});
