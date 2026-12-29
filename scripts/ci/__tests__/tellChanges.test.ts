import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';

const SCRIPT = path.resolve(__dirname, '../tellChanges.mjs');
const ONLY = 'only-documents=true\n';
const MORE = 'only-documents=false\n';

describe('what the workflow is told of a change', () => {
  let repository: TestRepository;
  let before: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.ts', 'a\n');
    before = repository.commit('One');
  });
  afterEach(() => repository.dispose());
  const told = (from: string) =>
    spawnSync(process.execPath, [SCRIPT, from], {
      cwd: repository.root,
      encoding: 'utf8',
    }).stdout;

  it.each([
    ['documents, wherever they lie', ['README.md', 'src/deep/DETAIL.md'], ONLY],
    ['a picture of the README', ['assets/page/line.png'], ONLY],
    ['another picture', ['packages/vscode/assets/plumbline.png'], MORE],
    ['a document that tests read', ['packages/vscode/NOTICE.md'], MORE],
    ['code beside a document', ['README.md', 'b.ts'], MORE],
    ['a name that only holds the ending', ['a.md.ts'], MORE],
  ])('knows %s', (_, files, wanted) => {
    files.forEach((file) => repository.write(file, 'x\n'));
    repository.commit('Two');
    expect(told(before)).toBe(wanted);
  });

  it('counts code that became a document, and code of a commit before the last', () => {
    repository.run(['mv', 'a.ts', 'a.md']);
    const second = repository.commit('Two');
    expect(told(before)).toBe(MORE);
    repository.write('b.ts', 'b\n');
    repository.commit('Three');
    repository.write('b.md', 'b\n');
    repository.commit('Four');
    expect(told(second)).toBe(MORE);
  });

  it.each([
    ['no commit, as for a run by hand', ''],
    ['zeros, as for a new branch', '0'.repeat(40)],
    ['a commit that is not there, as after a forced push', 'a'.repeat(40)],
    ['the same commit', 'HEAD'],
  ])('has everything run for %s', (_, from) => {
    expect(told(from)).toBe(MORE);
  });
});
