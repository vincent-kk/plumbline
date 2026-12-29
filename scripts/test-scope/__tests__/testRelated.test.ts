// filid:contract AC-scripts-related-tests
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { changedFiles } from '../lib/changedFiles.mjs';
import { isForEveryTest } from '../lib/isForEveryTest.mjs';
import { opensByPath } from '../lib/opensByPath.mjs';

describe('the tests that a change can break', () => {
  let repository: TestRepository;
  let before: string;
  const home = process.cwd();
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.ts', 'a\n');
    before = repository.commit('One');
    process.chdir(repository.root);
  });
  afterEach(() => {
    process.chdir(home);
    repository.dispose();
  });

  it('come from every commit since, from both names of a file, and from what is not committed', () => {
    repository.run(['mv', 'a.ts', 'a.md']);
    repository.commit('Two');
    repository.write('b.ts', 'b\n');
    repository.commit('Three');
    repository.write('b.ts', 'changed\n');
    repository.write('new.ts', 'new\n');
    expect(changedFiles(before)?.toSorted()).toEqual([
      ...['a.md', 'a.ts', 'b.ts', 'new.ts'],
    ]);
  });

  it.each([
    ['nothing', ''],
    ['zeros, as for a new branch', '0'.repeat(40)],
    ['a commit that is not there', 'a'.repeat(40)],
    ['an option', '--stat'],
  ])('are not known for %s', (_, since) => {
    expect(changedFiles(since)).toBe(undefined);
  });

  it('are found by the paths that they open, in the package and in what is made of it', () => {
    const tests = {
      'apps/vscode/src/__tests__/manifest.test.ts': "read('package.json')",
      'apps/vscode/src/__tests__/plain.test.ts': "import '../a';",
      'apps/cli/src/__tests__/bundle.test.ts': 'path.join(__dirname)',
      'packages/tools/src/__tests__/helpers/worker.ts': 'import.meta.dirname',
      'packages/tools/src/reader.ts': '__dirname',
    };
    for (const [file, text] of Object.entries(tests)) {
      repository.write(file, text);
    }
    const [manifest, , bundle, worker] = Object.keys(tests);
    expect(opensByPath(['apps/vscode/package.json'])).toEqual([manifest]);
    expect(opensByPath(['packages/features/src/a.ts'])).toEqual([manifest]);
    expect(opensByPath(['packages/tools/src/a.ts']).toSorted()).toEqual([
      ...[bundle, manifest, worker],
    ]);
    expect(opensByPath(['README.md'])).toEqual([]);
  });

  it('are all of them for what every test rests on', () => {
    const shared = ['pnpm-lock.yaml', 'scripts/test-limits/limits.ts'];
    const others = [
      ...['package.json', 'apps/vscode/package.json'],
      `scripts/test-scope/__tests__/${path.basename(__filename)}`,
    ];
    expect(shared.every(isForEveryTest)).toBe(true);
    expect(others.some(isForEveryTest)).toBe(false);
  });
});
