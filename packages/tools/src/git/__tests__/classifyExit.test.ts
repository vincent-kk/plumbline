// filid:contract AC-git-failure-kinds
import { describe, expect, it } from 'vitest';
import { classifyExit, type ProcessEnd } from '../lib/process/classifyExit';
import type { GitError } from '../types/gitError';

const exited = (exitCode: number, stderr = ''): ProcessEnd => ({
  cancelled: false,
  exitCode,
  signal: null,
  stderr,
});

describe('classifyExit', () => {
  it.each<[string, ProcessEnd, boolean, GitError | undefined]>([
    ['exit 0 is success', exited(0, 'warning: ignored'), false, undefined],
    [
      'ENOENT is git-missing',
      { ...exited(0), exitCode: null, spawnErrorCode: 'ENOENT' },
      false,
      { kind: 'git-missing' },
    ],
    [
      'another start error is spawn-failed',
      { ...exited(0), exitCode: null, spawnErrorCode: 'EACCES' },
      false,
      { kind: 'spawn-failed', code: 'EACCES' },
    ],
    [
      'ENOENT for a missing working folder is spawn-failed',
      {
        ...exited(0),
        exitCode: null,
        spawnErrorCode: 'ENOENT',
        cwdMissing: true,
      },
      false,
      { kind: 'spawn-failed', code: 'ENOENT' },
    ],
    [
      'the caller abort is cancelled',
      { ...exited(0), exitCode: null, signal: 'SIGTERM', cancelled: true },
      false,
      { kind: 'cancelled' },
    ],
    [
      'a foreign signal is killed',
      { ...exited(0), exitCode: null, signal: 'SIGKILL' },
      false,
      { kind: 'killed', signal: 'SIGKILL' },
    ],
    [
      '128 is fatal',
      exited(128, 'fatal: bad revision'),
      false,
      { kind: 'fatal', code: 128, stderr: 'fatal: bad revision' },
    ],
    [
      'dubious ownership is its own kind',
      exited(128, "fatal: detected dubious ownership in repository at '/r'"),
      true,
      { kind: 'dubious-ownership' },
    ],
    [
      '129 is usage',
      exited(129, 'usage: git blame'),
      false,
      { kind: 'usage', code: 129 },
    ],
    [
      'any other non-zero code is exit with its code',
      exited(1, ''),
      false,
      { kind: 'exit', code: 1, stderr: '' },
    ],
  ])('%s', (_label, end, background, expected) => {
    expect(classifyExit(end, background)).toEqual(expected);
  });
});
