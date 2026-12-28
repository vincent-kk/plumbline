// filid:contract AC-text-model-codex
import { afterEach, describe, expect, it } from 'vitest';
import { createCodexModel } from '../lib/codex/createCodexModel';
import { fakeProgram, never } from './helpers/fakeProgram';

const model = (name: string, more: object = {}) => ({
  ...{ model: name, displayName: name.toUpperCase(), isDefault: false },
  supportedReasoningEfforts: [{ reasoningEffort: 'low' }],
  ...more,
});
const item = (type: string, text?: string) => ({
  method: 'item/completed',
  params: { threadId: 't', item: { type, text } },
});
const ended = (turn: object = { status: 'completed' }) => ({
  ...{ method: 'turn/completed', params: { threadId: 't', turn } },
});

/** A `codex` that says these things to a text; some of its answers can be replaced. */
const codex = (said: readonly object[], replaced: object = {}) => {
  const results = {
    initialize: { result: {} },
    'account/read': {
      result: {
        account: { type: 'chatgpt', email: 'planted@example.org' },
        requiresOpenaiAuth: true,
      },
    },
    'thread/start': {
      result: {
        ...{ isolatedDynamicTools: true, modelProvider: 'openai' },
        thread: { id: 't' },
      },
    },
    ...replaced,
  };
  const pages = [
    { data: [model('one'), model('two', { hidden: true })], nextCursor: 'c' },
    { data: [model('three', { isDefault: true }), { model: 3 }] },
  ];
  return fakeProgram(
    'codex',
    `const results = ${JSON.stringify(results)};
     const pages = ${JSON.stringify(pages)};
     if (results[m.method]) { say({ method: 'noise', id: m.id }); say({ id: m.id, ...results[m.method] }); }
     else if (m.method === 'model/list') say({ id: m.id, result: pages[m.params.cursor ? 1 : 0] });
     else if (m.method === 'turn/start') { ${JSON.stringify(said)}.forEach(say); say({ id: m.id, result: {} }); }`,
  );
};
const ASKED = {
  ...{ model: 'gpt-1-one', effort: 'ultra', instructions: 'Say it well' },
  text: 'The change',
};

describe('codex', () => {
  let fake: ReturnType<typeof fakeProgram>;
  afterEach(() => fake.dispose());
  const write = () => createCodexModel(fake.options()).write(ASKED, never);
  const gotText = () => JSON.stringify(fake.heard()).includes('The change');

  it('tells its models, the usual one first', async () => {
    fake = codex([]);
    const found = await createCodexModel(fake.options()).models(never);
    expect(found).toEqual({
      ok: true,
      value: [
        { name: 'three', label: 'THREE', efforts: ['low'] },
        { name: 'one', label: 'ONE', efforts: ['low'] },
      ],
    });
  });

  it('lists very many', async () => {
    const data = Array.from({ length: 300_000 }, () => ({ model: 'one' }));
    fake = codex([], { 'model/list': { result: { data } } });
    const many = await createCodexModel(fake.options()).models(never);
    expect(many.ok && many.value.length).toBe(data.length);
  });

  it('gets the text in a thread without tools, and gives its last message', async () => {
    fake = codex([
      ...[item('userMessage'), item('reasoning'), item('agentMessage', 'Hm')],
      ...[item('agentMessage', 'fix: it'), ended()],
    ]);
    expect(await write()).toEqual({ ok: true, value: 'fix: it' });
    expect(fake.starts()[0]?.args).toEqual(['app-server']);
    const heard = fake.heard();
    expect(heard.map((one) => one.method)).toEqual([
      ...['initialize', 'initialized', 'account/read', 'thread/start'],
      'turn/start',
    ]);
    expect(heard[0]?.params).toMatchObject({
      capabilities: { experimentalApi: true },
    });
    expect(heard[3]?.params).toEqual({
      ...{ ephemeral: true, sandbox: 'read-only', approvalPolicy: 'never' },
      ...{ isolatedDynamicTools: true, environments: [], dynamicTools: [] },
      ...{ model: 'gpt-1-one', baseInstructions: 'Say it well' },
    });
    expect(heard[4]?.params).toEqual({
      ...{ threadId: 't', effort: 'ultra' },
      input: [{ type: 'text', text: 'The change', text_elements: [] }],
    });
  });

  it('tells whom it asks before it gets the text', async () => {
    fake = codex([ended()], {
      'thread/start': { result: { modelProvider: 'own', thread: { id: 't' } } },
    });
    const told: string[] = [];
    const onProvider = (name: string) => void told.push(name);
    await createCodexModel(fake.options({ onProvider })).write(ASKED, never);
    expect(told).toEqual(['own']);
    expect(gotText()).toBe(false);
  });

  it.each([
    ['astra', 'gpt-6.10-astra'],
    ['astra-6.9', 'gpt-6.9-astra'],
    ['astra-5.2', 'gpt-5.2-astra'],
  ])('finds the model of %s right before it writes', async (name, found) => {
    const data = [
      ...[model('gpt-6.9-astra'), model('gpt-6.10-astra')],
      model('gpt-7-astra', { hidden: true }),
    ];
    fake = codex([item('agentMessage', 'fix: it'), ended()], {
      'model/list': { result: { data } },
    });
    const told: string[] = [];
    const onModel = (one: string) => void told.push(one);
    const writer = createCodexModel(fake.options({ onModel }));
    const asked = { ...ASKED, model: name };
    expect(await writer.write(asked, never)).toEqual({
      ...{ ok: true, value: 'fix: it' },
    });
    const start = fake.heard().find((one) => one.method === 'thread/start');
    expect(start?.params).toMatchObject({ model: found });
    expect(told).toEqual([found]);
    expect(fake.starts()).toHaveLength(1);
  });

  it('takes no other model when it cannot list them', async () => {
    fake = codex([ended()], { 'model/list': { error: { message: 'Odd' } } });
    const writer = createCodexModel(fake.options());
    expect(await writer.write({ ...ASKED, model: 'astra' }, never)).toEqual({
      ...{ ok: false, error: { kind: 'failed', words: 'Odd' } },
    });
    expect(gotText()).toBe(false);
  });

  it('gets no text that is not wanted any more', async () => {
    fake = codex([item('agentMessage', 'fix: it'), ended()]);
    const asked = { ...ASKED, isWanted: async () => false };
    expect(await createCodexModel(fake.options()).write(asked, never)).toEqual({
      ...{ ok: false, error: { kind: 'cancelled' } },
    });
    expect(gotText()).toBe(false);
  });

  const account = (result: object) => ({ 'account/read': { result } });
  it.each<[string, object, object]>([
    [
      'a thread that may have tools',
      { 'thread/start': { result: { thread: { id: 't' } } } },
      { kind: 'has-tools' },
    ],
    ['a key', account({ account: { type: 'apiKey' } }), { kind: 'uses-key' }],
    [
      'no sign-in',
      account({ account: null, requiresOpenaiAuth: true }),
      { kind: 'signed-out' },
    ],
    [
      'another provider in its settings',
      account({ account: null, requiresOpenaiAuth: false }),
      { kind: 'other-provider' },
    ],
    [
      'another provider beside an account from before',
      account({ account: { type: 'chatgpt' }, requiresOpenaiAuth: false }),
      { kind: 'other-provider' },
    ],
    ...['own', undefined].map((modelProvider): [string, object, object] => [
      `the provider ${modelProvider} that uses its sign-in`,
      {
        'thread/start': {
          result: {
            ...{ isolatedDynamicTools: true, modelProvider },
            thread: { id: 't' },
          },
        },
      },
      { kind: 'other-provider' },
    ]),
    ['nothing said of a sign-in', account({}), { kind: 'signed-out' }],
    [
      'a model that it does not know',
      { 'thread/start': { error: { message: 'No such model' } } },
      { kind: 'failed', words: 'No such model' },
    ],
  ])('gets no text with %s', async (_, replaced, error) => {
    fake = codex([ended()], replaced);
    expect(await write()).toEqual({ ok: false, error });
    expect(gotText()).toBe(false);
  });

  const failed = (codexErrorInfo: unknown, message = 'Why') =>
    ended({ status: 'failed', error: { codexErrorInfo, message } });
  it.each<[string, readonly object[], object]>([
    [
      'the act of a tool',
      [item('commandExecution'), item('agentMessage', 'x'), ended()],
      { kind: 'has-tools' },
    ],
    [
      'a spent limit',
      [failed('usageLimitExceeded')],
      { kind: 'limited', words: 'Why' },
    ],
    ['a sign-in that ended', [failed('unauthorized')], { kind: 'signed-out' }],
    [
      'a broken connection',
      [failed({ httpConnectionFailed: {} })],
      { kind: 'failed', words: 'Why' },
    ],
    ['no message', [ended()], { kind: 'failed', words: '' }],
  ])('gives no text after %s', async (_, said, error) => {
    fake = codex(said);
    expect(await write()).toEqual({ ok: false, error });
  });
});
