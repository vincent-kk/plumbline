// filid:contract AC-graph-host-messages
import { describe, expect, it, vi } from 'vitest';
import type { OperationName } from '@plumbline/core/features/graph/actions';
import { readPageMessage } from '../lib/messages/readPageMessage';
import type { GraphForm } from '../types/graphForm';
import type { PageChoices, PageInputs } from '../types/pageInput';
import type { PageMessage } from '../types/pageMessage';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const SAID = { token: 't', request: 3 };
const OF_GRAPH = { ...SAID, graph: 2 };
const FORM: GraphForm = {
  ...{ order: 'date' as const, firstParentOnly: false, hidesTags: true },
  ...{ hidesStashes: false, onlyBranches: ['refs/heads/a'], hiddenRemotes: [] },
};

const NOTE_BUTTON = {
  label: 'Copy',
  act: { kind: 'copy', text: 'abc' },
} as const;

/** One of each kind, with every field it can have. */
const MESSAGES: {
  readonly [K in Exclude<PageMessage['kind'], 'preview' | 'run'>]: Extract<
    PageMessage,
    { readonly kind: K }
  >;
} = {
  ready: { kind: 'ready' },
  'choose-repository': { ...SAID, kind: 'choose-repository', place: 1 },
  filter: {
    ...{ ...SAID, kind: 'filter' },
    filters: {
      ...{ hidesInactive: true, hidesLocal: false, hidesRemote: false },
      inactiveDays: 90,
    },
  },
  form: { ...SAID, kind: 'form', form: FORM },
  columns: {
    ...{ ...SAID, kind: 'columns' },
    columns: {
      ...{ date: true, author: false, commit: true },
      ...{ dateWidth: 180, authorWidth: 90 },
    },
  },
  'files-view': { ...SAID, kind: 'files-view', isList: true },
  refresh: { ...SAID, kind: 'refresh' },
  visible: { ...OF_GRAPH, kind: 'visible', first: 4, last: 40 },
  select: { ...OF_GRAPH, kind: 'select', rows: [1, 2] },
  details: { ...OF_GRAPH, kind: 'details', row: 5 },
  compare: { ...OF_GRAPH, kind: 'compare', rows: [9, 2] },
  file: {
    ...{ ...SAID, kind: 'file', details: 1, file: 0, path: 'a' },
    act: 'open-change',
  },
  'piece-act': {
    ...{ ...SAID, kind: 'piece-act' },
    ...{ details: 1, name: 'reviewPull', at: 0 },
  },
  'follow-pull': { ...OF_GRAPH, kind: 'follow-pull', row: 5 },
  'leave-pull': { ...SAID, kind: 'leave-pull' },
  'look-up-pull': { ...SAID, kind: 'look-up-pull', follow: 2 },
  'open-pull': { ...OF_GRAPH, kind: 'open-pull', row: 5, number: 7 },
  search: {
    ...{ ...SAID, kind: 'search' },
    search: { text: 'fix', isCaseSensitive: false, isPattern: true },
  },
  'open-source-control': { ...SAID, kind: 'open-source-control' },
  notify: {
    ...{ ...SAID, kind: 'notify', tone: 'failed', text: 'It failed' },
    ...{ output: 'fatal: x', buttons: [NOTE_BUTTON] },
  },
  unfilter: { ...SAID, kind: 'unfilter', seek: 4 },
  optimize: { ...SAID, kind: 'optimize' },
  cancel: { ...SAID, kind: 'cancel', run: 1 },
  'force-stop': { ...SAID, kind: 'force-stop', run: 1, step: 'local' },
  'open-terminal': { ...SAID, kind: 'open-terminal', run: 1 },
};

const ref = 'refs/heads/a';
const [name, remote, message] = ['new', 'origin', 'Words'];
const at = { row: 7, commit: 'a'.repeat(40) };
/** The input and the choice of each operation, with every field they can have. */
const OPERATIONS: {
  readonly [N in OperationName]: readonly [PageInputs[N], PageChoices[N]];
} = {
  'switch-branch': [{ ref }, {}],
  'track-branch': [{ ref, name }, {}],
  'check-out-commit': [{ ...at }, {}],
  'create-branch': [{ ...at, name }, { switchesToIt: true }],
  'rename-branch': [{ ref, name }, {}],
  'delete-branch': [{ ref }, { force: true, alsoOnRemote: true }],
  'delete-remote-branch': [{ ref }, {}],
  'forget-remote-branch': [{ ref, commit: at.commit }, {}],
  'push-branch': [
    { ref, remote },
    { setsUpstream: true, force: 'lease' },
  ],
  fetch: [{ remote }, {}],
  pull: [{}, { way: 'rebase' }],
  'cherry-pick': [{ ...at }, {}],
  revert: [{ ...at }, {}],
  merge: [{ ref }, { alwaysMakesCommit: true }],
  rebase: [{ ref }, {}],
  reset: [{ ...at, mode: 'hard' }, {}],
  'drop-commit': [{ ...at }, {}],
  'create-tag': [{ ...at, name, message }, {}],
  'delete-tag': [{ ref }, {}],
  'push-tag': [{ ref, remote }, {}],
  'delete-remote-tag': [{ ref, remote }, {}],
  'push-stash': [...([{ message }, { includesUntracked: true }] as const)],
  'apply-stash': [{ ...at }, { dropsIt: true }],
  'drop-stash': [{ ...at }, {}],
  'branch-from-stash': [{ ...at, name }, {}],
  abort: [{}, {}],
  continue: [{}, {}],
  rewrite: [
    { groups: [{ commits: [at, at], message }, { commits: [at] }] },
    {},
  ],
  'undo-rewrite': [{ commit: at.commit }, {}],
};
const ALL: readonly object[] = [
  ...Object.values(MESSAGES),
  ...Object.entries(OPERATIONS).flatMap(([operation, [input, choice]]) => [
    { ...OF_GRAPH, kind: 'preview', operation, input },
    { ...SAID, kind: 'run', operation, preview: 4, choice },
  ]),
];
/** Fields that a message can lack, by the name they have in every one of them. */
const MAY_LACK = new Set([
  ...['message', 'at', 'switchesToIt', 'force'],
  ...['alsoOnRemote', 'setsUpstream', 'way', 'alwaysMakesCommit'],
  ...['includesUntracked', 'dropsIt', 'dateWidth', 'authorWidth', 'output'],
]);
const REMOTE_MAY_LACK = ['fetch', 'push-branch'];

/** Fields that hold one of some words. */
const WORDS = [
  ...['kind', 'operation', 'act', 'mode', 'order', 'way', 'force', 'tone'],
];
const FORGET = { kind: 'operation', operation: 'forget-remote-branch' };
const asked = (operation: OperationName, input: object) => ({
  ...{ ...OF_GRAPH, kind: 'preview', operation, input },
});

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/** Gives the message once for each field, however deep, with something else in the place of it. */
function* changed(
  message: Fields,
  change: (fields: Fields, field: string) => void,
): Generator<readonly [string, unknown]> {
  const walk = function* (
    path: readonly string[],
    at: Fields,
  ): Generator<string[]> {
    for (const [field, value] of Object.entries(at)) {
      yield [...path, field];
      if (isFields(value)) {
        yield* walk([...path, field], value);
      }
    }
  };
  for (const path of walk([], message)) {
    const copy = structuredClone(message);
    const owner = path
      .slice(0, -1)
      .reduce((at, field) => at[field] as Fields, copy);
    change(owner, path.at(-1) ?? '');
    yield [
      `${String(message.kind)} ${String(message.operation)} ${path.join('.')}`,
      copy,
    ];
  }
}

describe('a message of the page', () => {
  it('is read with all that it can have and with the least, for each kind and each operation', () => {
    const bare = [
      { ...OF_GRAPH, kind: 'preview', operation: 'fetch', input: {} },
      { ...SAID, kind: 'run', operation: 'pull', preview: 1, choice: {} },
      { ...SAID, kind: 'piece-act', details: 1, name: 'openCommit' },
    ];
    for (const one of [...ALL, ...bare]) {
      expect(readPageMessage(structuredClone(one))).toEqual(one);
    }
  });

  it('names only what a button of a note may do', () => {
    const acts: readonly [act: object, isRead: boolean][] = [
      [{ kind: 'copy', text: 'abc' }, true],
      [{ kind: 'open-terminal', run: 3 }, true],
      [{ kind: 'operation', operation: 'fetch' }, true],
      [{ kind: 'operation', operation: 'undo-rewrite', commit: 'a' }, false],
      [{ ...FORGET, ref, commit: at.commit }, true],
      [{ ...FORGET, ref }, false],
      [{ ...FORGET, ref, commit: 7 }, false],
      [{ kind: 'operation', operation: 'reset' }, false],
      [{ kind: 'open-terminal', run: 'git push' }, false],
    ];
    for (const [act, isRead] of acts) {
      const buttons = [{ label: 'Do', act }];
      const read = readPageMessage({ ...MESSAGES.notify, buttons });
      expect(read, JSON.stringify(act)).toEqual(
        isRead ? { ...MESSAGES.notify, buttons } : undefined,
      );
    }
  });

  it('loses whatever else it has, however deep', () => {
    for (const one of ALL) {
      for (const [label, copy] of changed(one as Fields, (fields) => {
        fields.more = 'x';
      })) {
        expect(readPageMessage(copy), label).toEqual(one);
      }
    }
    const choice = { force: 'always', alsoOnRemote: true };
    const other = {
      ...SAID,
      kind: 'run',
      operation: 'pull',
      preview: 1,
      choice,
    };
    expect(readPageMessage(other)).toEqual({ ...other, choice: {} });
  });

  it('is refused when it lacks a field', () => {
    for (const one of ALL) {
      const { operation } = one as Fields;
      for (const [label, copy] of changed(one as Fields, (fields, field) => {
        delete fields[field];
      })) {
        const field = label.split(/[ .]/).at(-1) ?? '';
        const mayLack =
          MAY_LACK.has(field) ||
          (field === 'remote' && REMOTE_MAY_LACK.includes(String(operation)));
        expect(readPageMessage(copy) !== undefined, label).toBe(mayLack);
      }
    }
  });

  it('is refused when a field is of another kind, or no word that is known', () => {
    const TEXTS = [null, 7, true, {}, []];
    const wrongFor = (field: string, value: unknown): readonly unknown[] => {
      if (Array.isArray(value)) {
        return [null, 7, 'x', {}, [null], [{}], [-1]];
      }
      switch (typeof value) {
        case 'string':
          return WORDS.includes(field) ? [...TEXTS, 'other', ''] : TEXTS;
        case 'number':
          return [...[null, '7', {}, [], Number.NaN, -1, Infinity], 1.5];
        case 'boolean':
          return [null, 1, 'true', {}];
        default:
          return [null, 7, 'x', []];
      }
    };
    let count = 0;
    for (const one of ALL) {
      for (let at = 0; at < 9; at++) {
        for (const [label, copy] of changed(one as Fields, (fields, field) => {
          const wrong = wrongFor(field, fields[field]);
          fields[field] = wrong[at % wrong.length];
        })) {
          count += 1;
          expect(readPageMessage(copy), `${label} ${at}`).toBeUndefined();
        }
      }
    }
    expect(count).toBeGreaterThan(2_000);
  });

  it('is refused when it is none, or has a name that every object has', () => {
    const names = ['constructor', '__proto__', 'toString', '', 7, null];
    const all = [
      ...[undefined, null, 'ready', 7, [], {}, () => 1],
      ...names.map((kind) => ({ ...OF_GRAPH, kind })),
      ...names.flatMap((operation) => [
        { ...OF_GRAPH, kind: 'preview', operation, input: {} },
        { ...SAID, kind: 'run', operation, preview: 1, choice: {} },
      ]),
    ];
    all.forEach((one) => expect(readPageMessage(one)).toBeUndefined());
  });

  it.each<[string, number, (size: number) => object]>([
    [
      'a name',
      250,
      (size) => asked('create-tag', { ...at, name: 'x'.repeat(size) }),
    ],
    [
      'words',
      100_000,
      (size) => asked('push-stash', { message: 'x'.repeat(size) }),
    ],
    ['a reference', 1_024, (size) => asked('merge', { ref: 'x'.repeat(size) })],
    [
      'groups',
      2_000,
      (size) =>
        asked('rewrite', { groups: Array(size).fill({ commits: [at] }) }),
    ],
    [
      'commits in all groups together',
      2_000,
      (size) =>
        asked('rewrite', {
          groups: [{ commits: [at] }, { commits: Array(size - 1).fill(at) }],
        }),
    ],
    [
      'rows',
      2_000,
      (size) => ({ ...MESSAGES.select, rows: Array(size).fill(1) }),
    ],
    [
      'branches',
      5_000,
      (size) => ({
        ...MESSAGES.form,
        form: { ...FORM, onlyBranches: Array(size).fill('x') },
      }),
    ],
    [
      'what is looked for',
      200,
      (size) => ({
        ...MESSAGES.search,
        search: { ...MESSAGES.search.search, text: 'x'.repeat(size) },
      }),
    ],
    [
      'rows on the screen',
      500,
      (size) => ({ ...MESSAGES.visible, first: 9, last: 8 + size }),
    ],
    [
      'pixels',
      10_000,
      (size) => ({
        ...MESSAGES.columns,
        columns: { ...MESSAGES.columns.columns, dateWidth: size },
      }),
    ],
    [
      'days',
      3_650,
      (size) => ({
        ...MESSAGES.filter,
        filters: { ...MESSAGES.filter.filters, inactiveDays: size },
      }),
    ],
  ])('has at most so many of %s', (_, most, make) => {
    expect(readPageMessage(make(most))).toEqual(make(most));
    expect(readPageMessage(make(most + 1))).toBeUndefined();
  });

  it('is refused when its rows or its words make no sense', () => {
    const { compare, filter, visible } = MESSAGES;
    const all = [
      { ...visible, first: 5, last: 4 },
      ...[[], [1], [1, 2, 3]].map((rows) => ({ ...compare, rows })),
      { ...filter, filters: { ...filter.filters, inactiveDays: 0 } },
      { ...MESSAGES['piece-act'], name: 'other' },
    ];
    all.forEach((one) => expect(readPageMessage(one)).toBeUndefined());
  });
});
