// filid:contract AC-git-fetch-forms
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { GIT_FETCH } from '../constants/fetchForms';
import { buildInvocation } from '../lib/invocation/buildInvocation';

const A = 'a'.repeat(40);
const QUIET = [
  '--no-tags',
  '--refmap=',
  '--no-write-fetch-head',
  '--no-recurse-submodules',
  '--no-auto-maintenance',
  '--no-write-commit-graph',
  '--',
];
const OBJECTS = [
  '--no-tags',
  '--no-write-fetch-head',
  '--recurse-submodules=no',
  '--filter=blob:none',
  '--no-auto-maintenance',
  '--no-write-commit-graph',
  '--stdin',
];
const build = (...args: string[]) =>
  buildInvocation(['fetch', ...args], { userAction: true });

describe('a fetch', () => {
  it('runs in its three forms', () => {
    expect([GIT_FETCH.pull, GIT_FETCH.objects]).toEqual([QUIET, OBJECTS]);
    for (const args of [
      ['origin', ...OBJECTS],
      [...QUIET, 'origin', A],
      [...QUIET, 'origin', A, 'b'.repeat(64)],
      [...QUIET, '-odd', A],
      [...QUIET, 'origin', 'refs/pull/7/head'],
    ]) {
      expect(build(...args).slice(-args.length)).toEqual(args);
    }
  });

  it.each<[string, string[]]>([
    ['nothing', []],
    ['a remote alone', ['origin']],
    ['no commit', [...QUIET, 'origin']],
    ['a branch', [...QUIET, 'origin', 'refs/heads/main']],
    ['a branch that makes one here', [...QUIET, 'origin', 'main:refs/heads/x']],
    ['an id with a target', [...QUIET, 'origin', `${A}:refs/heads/x`]],
    ['a forced id', [...QUIET, 'origin', `+${A}`]],
    ['a short id', [...QUIET, 'origin', 'aaaaaaa']],
    ['a pull request 0', [...QUIET, 'origin', 'refs/pull/0/head']],
    ['a pattern', [...QUIET, 'origin', 'refs/pull/*/head']],
    ['an id beside a head', [...QUIET, 'origin', A, 'refs/pull/7/head']],
    ['two heads', [...QUIET, 'origin', 'refs/pull/7/head', 'refs/pull/8/head']],
    ['an address', [...QUIET, 'ext::sh -c x', A]],
    ['a remote with a plus', [...QUIET, '+origin', A]],
    ['another option', ['--prune', ...QUIET, 'origin', A]],
    [
      'another option for a fixed one',
      ['--prune', ...QUIET.slice(1), 'origin', A],
    ],
    ['an option less', [...QUIET.slice(1), 'origin', A]],
    ['an option for a remote', ['--upload-pack=x', ...OBJECTS]],
    ['another option for objects', ['origin', ...OBJECTS, '--prune']],
  ])('is refused with %s', (_, args) => {
    expect(() => build(...args)).toThrow(TypeError);
  });
});

describe('the commits of a pull request', () => {
  let server: TestRepository;
  let clone: TestRepository | undefined;
  beforeEach(() => (server = TestRepository.create()));
  afterEach(() => {
    clone?.dispose();
    server.dispose();
  });

  it.each([[[]], [['--depth=1']], [['--filter=blob:none']]])(
    'arrive in a clone made with %j, and nothing else changes',
    async (options) => {
      server.write('a.txt', '1\n');
      server.commit('Base');
      server.run(['checkout', '-q', '-b', 'release']);
      server.write('r.txt', '1\n');
      const base = server.commit('Release');
      server.write('a.txt', '2\n');
      const forced = server.commit('Work');
      server.run(['commit', '-q', '--amend', '-m', 'Forced']);
      const head = server.head();
      server.run(['update-ref', 'refs/pull/7/head', head]);
      server.run(['tag', 'new-tag']);
      server.run(['checkout', '-q', '-']);
      server.run(['branch', '-q', '-D', 'release']);
      server.run(['config', 'uploadpack.allowFilter', 'true']);
      server.run([
        'clone',
        '-q',
        ...options,
        `file://${server.root}`,
        path.join(path.dirname(server.root), 'clone'),
      ]);
      clone = server.adopt('clone');
      clone.run(['tag', 'mine']);
      clone.run(['update-ref', 'refs/remotes/origin/gone', 'HEAD']);
      for (const [key, value] of [
        ['fetch.prune', 'true'],
        ['fetch.pruneTags', 'true'],
        ['fetch.writeCommitGraph', 'true'],
        ['remote.origin.followRemoteHEAD', 'always'],
      ] as const) {
        clone.run(['config', key, value]);
      }
      const { root } = clone;
      const files = () => [
        String(clone?.run(['for-each-ref']).stdout),
        fs.existsSync(path.join(root, '.git/FETCH_HEAD')),
        fs.existsSync(path.join(root, '.git/objects/info/commit-graph')),
        fs.existsSync(path.join(root, '.git/objects/info/commit-graphs')),
      ];
      const before = files();
      for (const wants of [[base, head], [forced], ['refs/pull/7/head']]) {
        expect(
          await testRunner().run(
            { root },
            ['fetch', ...GIT_FETCH.pull, 'origin', ...wants],
            { userAction: true },
          ),
        ).toMatchObject({ ok: true });
      }
      expect(files()).toEqual(before);
      for (const id of [base, head, forced]) {
        expect(String(clone.run(['cat-file', '-t', id]).stdout).trim()).toBe(
          'commit',
        );
      }
    },
  );
});
