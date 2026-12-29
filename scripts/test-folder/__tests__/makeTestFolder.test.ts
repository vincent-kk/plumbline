import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { makeTestFolder } from '../makeTestFolder';

describe('the temporary folder of a test run', () => {
  let parent: string;
  beforeEach(() => {
    parent = fs.mkdtempSync(path.join(os.tmpdir(), 'test-folder-'));
  });
  afterEach(() => fs.rmSync(parent, { recursive: true, force: true }));

  it('is named for the process and deletes those of runs that were killed', () => {
    for (const name of [
      'plumbline-tests-11-abcdef',
      'plumbline-tests-22-abcdef',
      'plumbline-tests-notes',
      'plumbline-other-11-abcdef',
    ]) {
      fs.mkdirSync(path.join(parent, name, 'left'), { recursive: true });
    }
    const made = makeTestFolder(parent, 33, (pid) => pid === 22);
    expect(path.basename(made)).toMatch(/^plumbline-tests-33-/);
    expect(fs.readdirSync(parent).sort()).toEqual(
      [
        'plumbline-other-11-abcdef',
        'plumbline-tests-22-abcdef',
        'plumbline-tests-notes',
        path.basename(made),
      ].sort(),
    );
  });

  needs('modesThatRefuse').it(
    'is made beside a folder that cannot be deleted, as one of another user',
    () => {
      const left = path.join(parent, 'plumbline-tests-11-abcdef');
      fs.mkdirSync(path.join(left, 'held'), { recursive: true });
      fs.chmodSync(left, 0o555);
      try {
        const made = makeTestFolder(parent, 33, () => false);
        expect(fs.existsSync(made)).toBe(true);
      } finally {
        fs.chmodSync(left, 0o755);
      }
    },
  );

  it('is where the tests of this run make their folders', () => {
    expect(os.tmpdir()).toMatch(/plumbline-tests-\d+-/);
  });
});
