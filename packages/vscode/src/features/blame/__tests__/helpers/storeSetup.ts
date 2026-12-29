import { vi } from 'vitest';
import * as vscode from 'vscode';
import { createDocumentStore } from '../../lib/documents/createDocumentStore';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameAnswer } from '@plumbline/core/tools/blame-engine';
import {
  answerOf,
  fakeDependencies,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { showEditors } from '#vscode/__tests__/helpers/fakeVscode';

/** The `HEAD` the store starts at. */
export const M = 'a'.repeat(40);
/** Another commit, for a `HEAD` that moves. */
export const X = 'b'.repeat(40);
/** The answer of a file that is saved as at `HEAD`, which alone has a key. */
export const keyed: BlameAnswer = {
  ...answerOf(M, 2),
  key: {
    ...{ commit: M, path: Buffer.from('a.txt'), options: '' },
    ...{ shallowHash: '', graftsHash: '', gitVersion: '2' },
  },
};
/** Runs what is due now, without letting time pass. */
export const flush = () => vi.advanceTimersByTimeAsync(0);

/** A store over hand-answered dependencies, at `HEAD` `M`. */
export function setup() {
  const fake = fakeDependencies(M);
  const records = new Map<string, DocumentRecord>();
  const drawn: vscode.TextDocument[] = [];
  const store = createDocumentStore(fake.deps, records, (document) =>
    drawn.push(document),
  );
  // The same events reach it as in createBlame.ts.
  const { workspace } = vscode;
  workspace.onDidChangeTextDocument(({ contentChanges, document }) =>
    store.changed(document, contentChanges),
  );
  workspace.onDidSaveTextDocument(store.refresh);
  workspace.onDidCloseTextDocument(store.close);
  const of = (kind: string) => fake.calls.filter((call) => call.kind === kind);
  return {
    ...fake,
    drawn,
    records,
    store,
    of,
    /** Shows documents, the first one active, and lets their refreshes reach the engine. */
    show: async (...documents: FakeDocument[]) => {
      const editors = documents.map((document) => new FakeEditor(document));
      showEditors(editors);
      store.showNew(editors);
      store.reprioritize();
      await flush();
    },
    record: (document: vscode.TextDocument) =>
      records.get(document.uri.toString()),
  };
}

/** A document of the test worktree. */
export const file = (name: string, text = 'one\ntwo\n') =>
  new FakeDocument(`/repo/${name}`, text);
