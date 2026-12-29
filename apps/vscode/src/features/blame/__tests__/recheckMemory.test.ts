// filid:contract AC-blame-view-recheck
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import type { BlameDependencies } from '../types/blameDependencies';
import type { DocumentRecord } from '../types/documentRecord';
import { createRecheckMemory } from '../lib/documents/createRecheckMemory';
import { createRecheckScheduler } from '../lib/documents/createRecheckScheduler';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const WT = '/repo/.git';
const OTHER = '/other/.git';
const B = Uint8Array.from(Buffer.from('b.txt'));
const M = 'a'.repeat(40);
const X = 'b'.repeat(40);
const SLOT = [WT, B, M, '-w'] as const;
const OTHER_SLOT = [OTHER, B, M, '-w'] as const;

describe('the recheck memory', () => {
  it('rechecks a file opened again at a HEAD that came back while it was closed', () => {
    const memory = createRecheckMemory();
    memory.headSeen(WT, M);
    memory.add(SLOT, 1);
    // B closes; another file of the worktree opens at X and closes.
    memory.headSeen(WT, X);
    // B opens again, as a new record, at M.
    memory.headSeen(WT, M);
    expect(memory.has(SLOT, 1)).toBe(false);
  });

  it('keeps a recheck while HEAD stays, and forgets only the worktree that moved', () => {
    const memory = createRecheckMemory();
    memory.headSeen(WT, M);
    memory.headSeen(OTHER, M);
    memory.add(SLOT, 1);
    memory.add(OTHER_SLOT, 1);
    memory.headSeen(WT, M);
    expect(memory.has(SLOT, 1)).toBe(true);
    memory.headSeen(OTHER, X);
    expect([memory.has(SLOT, 1), memory.has(OTHER_SLOT, 1)]).toEqual([
      true,
      false,
    ]);
  });

  it('counts no recheck of an earlier mask era', () => {
    const memory = createRecheckMemory();
    memory.headSeen(WT, M);
    memory.add(SLOT, 1);
    expect([memory.has(SLOT, 1), memory.has(SLOT, 2)]).toEqual([true, false]);
  });
});

describe('the rechecks that were started', () => {
  afterEach(resetHost);

  it('are told in their order, the last hundred of them', async () => {
    const documents = Array.from(
      { length: 103 },
      (_, at) => new FakeDocument(`/repo/f${at}`, ''),
    );
    showEditors(documents.map((document) => ({ document })));
    const records = new Map(
      documents.map((document, at) => [
        document.uri.toString(),
        {
          ...{ answer: { source: 'cache' }, head: M },
          file: { worktree: { gitDir: WT }, path: Buffer.from(`f${at}`) },
        } as unknown as DocumentRecord,
      ]),
    );
    const deps = {
      ...{ maskEra: () => 1, recheckDelayMs: 0 },
      engine: { recheck: async () => ({ ok: true, value: false }) },
    } as unknown as BlameDependencies;
    const { schedule, started } = createRecheckScheduler(
      deps,
      records,
      (_, work) => work(new AbortController().signal),
      async () => undefined,
    );
    const nameOf = ({ uri }: Pick<vscode.TextDocument, 'uri'>) =>
      `${uri.toString()} ${M}`;
    documents.slice(0, 2).forEach(schedule);
    await expect.poll(() => started).toEqual(documents.slice(0, 2).map(nameOf));
    documents.slice(2).forEach(schedule);
    await expect.poll(() => started).toEqual(documents.slice(3).map(nameOf));
  });

  it('run once for each set of options that an answer was blamed with', async () => {
    const document = new FakeDocument('/repo/b.txt', '');
    showEditors([{ document }]);
    const answerWith = (options: string) => ({
      ...{ source: 'cache', key: { options } },
    });
    const record = {
      ...{ answer: answerWith('-w -M'), head: M },
      file: { worktree: { gitDir: WT }, path: B },
    } as unknown as DocumentRecord;
    const deps = {
      ...{ maskEra: () => 1, recheckDelayMs: 0 },
      engine: { recheck: async () => ({ ok: true, value: false }) },
    } as unknown as BlameDependencies;
    const { schedule, started } = createRecheckScheduler(
      deps,
      new Map([[document.uri.toString(), record]]),
      (_, work) => work(new AbortController().signal),
      async () => undefined,
    );
    const counts: number[] = [];
    for (const options of ['-w -M', '-w -M', '-w', '-w', '-w -M']) {
      record.answer = answerWith(options) as DocumentRecord['answer'];
      schedule(document);
      await new Promise((done) => setTimeout(done, 5));
      counts.push(started.length);
    }
    expect(counts).toEqual([1, 1, 2, 2, 2]);
  });
});
