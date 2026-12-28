// filid:contract AC-git-start-failure
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { startFailure } from '../lib/process/startFailure';

describe('why git could not be started', () => {
  it('is its folder and not git where the system says only that something is missing', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'start-failure-'));
    const file = path.join(folder, 'file');
    fs.writeFileSync(file, '');
    expect(startFailure('ENOENT', folder)).toEqual({
      ...{ spawnErrorCode: 'ENOENT', cwdMissing: false },
    });
    expect(startFailure('ENOENT', path.join(folder, 'none'))).toEqual({
      ...{ spawnErrorCode: 'ENOENT', cwdMissing: true },
    });
    expect(startFailure('ENOENT', file)).toEqual({
      ...{ spawnErrorCode: 'ENOTDIR', cwdMissing: false },
    });
    expect(startFailure('EACCES', file)).toEqual({
      ...{ spawnErrorCode: 'EACCES', cwdMissing: false },
    });
    fs.rmSync(folder, { recursive: true });
  });
});
