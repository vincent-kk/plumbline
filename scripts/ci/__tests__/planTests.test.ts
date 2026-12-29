// filid:contract AC-scripts-github-jobs
import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';

const SCRIPT = path.resolve(__dirname, '../planTests.mjs');
const MASTER = 'refs/heads/master';
const MANIFEST = 'apps/vscode/package.json';

describe('what the workflow is told of a change', () => {
  let repository: TestRepository;
  let before: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write(MANIFEST, '{ "version": "1.0.0" }\n');
    repository.write('apps/a.ts', 'a\n');
    before = repository.commit('One');
    repository.run(['tag', 'v1.0.0']);
    repository.run(['update-ref', 'refs/remotes/origin/master', before]);
  });
  afterEach(() => repository.dispose());

  /** Runs the script as GitHub does, and gives the names of the jobs without what all of them share. */
  const told = (event: string, ref: string, env: Record<string, string>) => {
    const { stdout } = spawnSync(process.execPath, [SCRIPT], {
      ...{ cwd: repository.root, encoding: 'utf8' },
      env: {
        ...process.env,
        ...{ GITHUB_EVENT_NAME: event, GITHUB_REF: ref, ...env },
      },
    });
    const { since, jobs, cli } = Object.fromEntries(
      stdout.split('\n').map((line) => line.split(/=(.*)/s)),
    ) as Record<string, string>;
    const names = (JSON.parse(jobs ?? '') as { name: string }[]).map(
      ({ name }) => name.replace(/-\S+/, ''),
    );
    return { since, names, cli };
  };
  const change = (...files: string[]) => {
    files.forEach((file) => repository.write(file, 'x\n'));
    return repository.commit('Two');
  };
  const pushed = () => told('push', MASTER, { BEFORE: before, INPUTS: 'null' });

  const UNIT = ['ubuntu (unit)', 'windows (unit 1/2)', 'windows (unit 2/2)'];
  const ALL = [
    ...['ubuntu (unit)', 'ubuntu (window)', 'windows (unit 1/2)'],
    ...['windows (unit 2/2)', 'windows (window)'],
  ];
  it.each([
    ['documents', ['README.md', 'apps/vscode/src/DETAIL.md'], []],
    ['a picture of the README', ['assets/page/line.png'], []],
    ['a document that tests read', ['apps/vscode/NOTICE.md'], UNIT],
    ['a unit test', ['apps/vscode/src/a/__tests__/a.test.ts'], UNIT],
    ['the command-line tool', ['apps/cli/src/index.ts'], UNIT],
    ['the extension', ['README.md', 'apps/vscode/src/a.ts'], ALL],
    ['a test in a window', ['apps/vscode/src/__tests__/extension/a.ts'], ALL],
  ])('has only the jobs for %s', (_, files, wanted) => {
    change(...files);
    const { since, names } = pushed();
    expect(since).toBe(before);
    expect(names).toEqual(wanted.map((name) => `Related tests on ${name}`));
  });

  it('has the oldest Node only for the command-line tool and what it is made of', () => {
    change('apps/vscode/src/a.ts');
    expect(pushed().cli).toBe('false');
    change('packages/tools/src/a.ts');
    expect(pushed().cli).toBe('true');
  });

  it('compares a branch with the point at which it left, whatever was pushed last', () => {
    const second = change('apps/cli/src/a.ts');
    change('README.md');
    const env = { BEFORE: second, INPUTS: '{}' };
    for (const [event, ref] of [
      ['push', 'refs/heads/try/a'],
      ['pull_request', 'refs/pull/1/merge'],
    ] as const) {
      const { since, names } = told(event, ref, env);
      expect([since, names.length]).toEqual([before, 3]);
    }
  });

  it('has everything on every system for a version without a tag, on master alone', () => {
    repository.write(MANIFEST, '{ "version": "1.0.1" }\n');
    repository.commit('Two');
    const { since, names } = pushed();
    expect([since, names.length]).toEqual(['', 9]);
    expect(names).toContain('Tests on macos (window 2/2)');
    const branch = told('push', 'refs/heads/try/a', { INPUTS: '{}' });
    expect(branch.names.join()).not.toContain('macos');
  });

  it('has every test when it cannot know, or when all rest on what changed', () => {
    const zeros = { BEFORE: '0'.repeat(40) };
    const everything = ALL.map((name) => `Tests on ${name}`);
    expect(told('push', MASTER, zeros)).toMatchObject({
      ...{ since: '', names: everything },
    });
    change('pnpm-lock.yaml');
    expect(pushed()).toMatchObject({ since: '', names: everything });
  });

  it('has what somebody chose by hand', () => {
    const inputs = { systems: 'windows', checks: 'unit tests' };
    const run = (more: object) =>
      told('workflow_dispatch', MASTER, {
        INPUTS: JSON.stringify({ ...inputs, ...more }),
      }).names;
    expect(run({ tests: '' })).toEqual([
      ...['Tests on windows (unit 1/2)', 'Tests on windows (unit 2/2)'],
    ]);
    expect(run({ tests: 'packages/tools/src/git' })).toEqual([
      'Chosen tests on windows (unit)',
    ]);
  });
});
