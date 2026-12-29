// filid:contract AC-git-not-fetched
import { describe, expect, it } from 'vitest';
import { classifyExit, type ProcessEnd } from '../lib/process/classifyExit';
import type { GitError } from '../types/gitError';

const exited = (exitCode: number, stderr: string): ProcessEnd => ({
  cancelled: false,
  exitCode,
  signal: null,
  stderr,
});

describe('data a call without lazy fetching lacks', () => {
  it.each<[string, ProcessEnd, boolean, GitError]>([
    [
      'a promisor fetch in a background call is data-not-fetched',
      exited(128, 'fatal: could not fetch 1234 from promisor remote'),
      true,
      {
        kind: 'data-not-fetched',
        stderr: 'fatal: could not fetch 1234 from promisor remote',
      },
    ],
    [
      'an unreadable blob in a background call is data-not-fetched',
      exited(128, 'error: Cannot read blob 1234'),
      true,
      { kind: 'data-not-fetched', stderr: 'error: Cannot read blob 1234' },
    ],
    [
      'an unreadable tree in a background call is data-not-fetched',
      exited(128, 'fatal: unable to read tree (1234)'),
      true,
      { kind: 'data-not-fetched', stderr: 'fatal: unable to read tree (1234)' },
    ],
    [
      'a blob that diff cannot read in a background call is data-not-fetched',
      exited(128, `fatal: unable to read ${'1a'.repeat(20)}`),
      true,
      {
        kind: 'data-not-fetched',
        stderr: `fatal: unable to read ${'1a'.repeat(20)}`,
      },
    ],
    [
      'a tree that diff cannot read in a background call is data-not-fetched',
      exited(128, `error: bad tree object ${'1a'.repeat(20)}`),
      true,
      {
        kind: 'data-not-fetched',
        stderr: `error: bad tree object ${'1a'.repeat(20)}`,
      },
    ],
    [
      'a blob that cat-file cannot read in a background call is data-not-fetched',
      exited(128, 'fatal: git cat-file 1234:a file.txt: bad file\n'),
      true,
      {
        kind: 'data-not-fetched',
        stderr: 'fatal: git cat-file 1234:a file.txt: bad file\n',
      },
    ],
    [
      'another unreadable thing in a background call stays fatal',
      exited(128, 'fatal: unable to read index file'),
      true,
      { kind: 'fatal', code: 128, stderr: 'fatal: unable to read index file' },
    ],
    [
      'the same message in a foreground call stays fatal',
      exited(128, 'fatal: unable to read tree (1234)'),
      false,
      { kind: 'fatal', code: 128, stderr: 'fatal: unable to read tree (1234)' },
    ],
    [
      'a missing path stays fatal even in a background call',
      exited(128, 'fatal: no such path nope in HEAD'),
      true,
      { kind: 'fatal', code: 128, stderr: 'fatal: no such path nope in HEAD' },
    ],
  ])('%s', (_label, end, background, expected) => {
    expect(classifyExit(end, background)).toEqual(expected);
  });
});
