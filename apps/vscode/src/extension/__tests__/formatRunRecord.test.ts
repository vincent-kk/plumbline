// filid:contract AC-extension-log-record
import { describe, expect, it, vi } from 'vitest';
import { formatFaultRecord } from '../lib/logging/formatFaultRecord';
import { formatModelRecord } from '../lib/logging/formatModelRecord';
import { formatProviderRecord } from '../lib/logging/formatProviderRecord';
import { formatWithheldRecord } from '../lib/logging/formatWithheldRecord';
import { formatRequestRecord } from '../lib/logging/formatRequestRecord';
import { formatWriteRecord } from '../lib/logging/formatWriteRecord';
import { formatRunRecord } from '../lib/logging/formatRunRecord';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('formatRunRecord', () => {
  const at = new Date(Date.UTC(2026, 11, 22, 3, 0, 0));

  it('holds the time, the duration, the exit code and the error kind', () => {
    expect(
      formatRunRecord({
        at,
        durationMs: 12.4,
        exitCode: 128,
        errorKind: 'fatal',
      }),
    ).toBe('2026-12-22T03:00:00.000Z git 12ms exit=128 kind=fatal');
  });

  it('writes a success and a run without an exit code', () => {
    expect(
      formatRunRecord({ at, durationMs: 3, exitCode: 0, errorKind: undefined }),
    ).toBe('2026-12-22T03:00:00.000Z git 3ms exit=0 kind=ok');
    expect(
      formatRunRecord({
        at,
        durationMs: 3,
        exitCode: null,
        errorKind: 'killed',
      }),
    ).toBe('2026-12-22T03:00:00.000Z git 3ms exit=none kind=killed');
  });

  it('has no field for arguments, paths, addresses or git messages', () => {
    const record = { at, durationMs: 1, exitCode: 128, errorKind: 'fatal' };
    expect(Object.keys(record).sort()).toEqual([
      'at',
      'durationMs',
      'errorKind',
      'exitCode',
    ]);
    expect(formatRunRecord(record)).not.toMatch(/https?:|\/|@/);
  });

  it('writes a request to GitHub with its question, status and failure kind only', () => {
    const question = 'opened-pull';
    expect(
      formatRequestRecord(at, { question, durationMs: 311.6, status: 200 }),
    ).toBe(
      '2026-12-22T03:00:00.000Z github opened-pull 312ms status=200 kind=ok',
    );
    expect(
      formatRequestRecord(at, { question, durationMs: 5, failure: 'failed' }),
    ).toBe(
      '2026-12-22T03:00:00.000Z github opened-pull 5ms status=none kind=failed',
    );
  });

  it('writes a fault of the extension with its code or its class only', () => {
    const message = "ENOENT: no such file, open '/Users/ann/a.txt'";
    const missing = Object.assign(new Error(message), { code: 'ENOENT' });
    expect(
      [missing, new TypeError(message), message].map((one) =>
        formatFaultRecord(at, one),
      ),
    ).toEqual([
      '2026-12-22T03:00:00.000Z a change of a repository could not be told of (ENOENT)',
      '2026-12-22T03:00:00.000Z a change of a repository could not be told of (TypeError)',
      '2026-12-22T03:00:00.000Z a change of a repository could not be told of (string)',
    ]);
  });

  it('ends with the command when a repository was changed', () => {
    const at = new Date('2026-12-22T03:00:00.000Z');
    const command = 'git switch main';
    const write = { command, step: 'local', durationMs: 12.4 } as const;
    expect(
      formatWriteRecord(at, { ...write, kind: 'exited', exitCode: 0 }),
    ).toBe(
      '2026-12-22T03:00:00.000Z git 12ms exit=0 kind=exited git switch main',
    );
    expect(formatWriteRecord(at, { ...write, kind: 'cancelled' })).toBe(
      '2026-12-22T03:00:00.000Z git 12ms exit=none kind=cancelled git switch main',
    );
  });
});

it('names whom a program asks, and nothing that could be an address', () => {
  const at = new Date(Date.UTC(2026, 11, 22, 3, 0, 0));
  const line = (name: string) => formatProviderRecord(at, 'codex', name);
  expect(line('openai')).toBe('2026-12-22T03:00:00.000Z codex provider=openai');
  expect(line('https://me:key@host/v1\nx')).not.toMatch(/[/@\n]|:key/);
  expect(line('x'.repeat(500)).length).toBeLessThan(90);
});

it('names the model that writes, and nothing that could be a line of its own', () => {
  const at = new Date(Date.UTC(2026, 11, 22, 3, 0, 0));
  const line = (name: string) => formatModelRecord(at, 'codex', name);
  expect(line('gpt-6.3-astra')).toBe(
    '2026-12-22T03:00:00.000Z codex model=gpt-6.3-astra',
  );
  expect(line('a\nb@c/d')).toBe('2026-12-22T03:00:00.000Z codex model=a_b_c_d');
});

it('counts the files of which not all was sent, and names none', () => {
  const at = new Date('2026-12-22T03:00:00.000Z');
  expect(formatWithheldRecord(at, 1, 2)).toBe(
    '2026-12-22T03:00:00.000Z commit-message names-only=1 shortened=2',
  );
});
