// filid:contract AC-text-model-claude
import { afterEach, describe, expect, it } from 'vitest';
import { createClaudeModel } from '../lib/claude/createClaudeModel';
import { fakeProgram, never } from './helpers/fakeProgram';

const MODELS = [
  {
    ...{ value: 'default', displayName: 'Usual', supportsEffort: true },
    supportedEffortLevels: ['low', 'new-word'],
  },
  { value: 'small', resolvedModel: 'claude-small-2-1' },
  { value: 'smallplan', resolvedModel: 'claude-small-2-1' },
  { value: 'old' },
  { displayName: 'without a name' },
];
const ACCOUNT = { email: 'planted@example.org', apiKeySource: 'none' };
const INIT = {
  ...{ type: 'system', subtype: 'init', tools: [], mcp_servers: [] },
  apiKeySource: 'none',
};
const RESULT = { type: 'result', is_error: false, result: 'fix: it' };

/** A `claude` that begins and then says these things to a text. */
const claude = (
  said: readonly object[],
  {
    account = ACCOUNT,
    response = {},
  }: { account?: object; response?: object } = {},
) => {
  const answer = {
    ...{ subtype: 'success', request_id: 'first' },
    response: { account, models: MODELS },
    ...response,
  };
  return fakeProgram(
    'claude',
    `if (m.type === 'control_request') say({ type: 'control_response', response: ${JSON.stringify(answer)} });
     if (m.type === 'user') ${JSON.stringify(said)}.forEach(say);`,
  );
};
const ASKED = {
  ...{ model: 'default', effort: 'low', instructions: 'Say "it"\nwell' },
  text: 'The change\nof two lines',
};

describe('claude', () => {
  let fake: ReturnType<typeof fakeProgram>;
  afterEach(() => fake.dispose());

  it('tells its models and their efforts, and nothing of the account', async () => {
    fake = claude([]);
    const found = await createClaudeModel(fake.options()).models(never);
    expect(found).toEqual({
      ok: true,
      value: [
        { name: 'default', label: 'Usual', efforts: ['low', 'new-word'] },
        {
          ...{ name: 'small', label: 'small', efforts: [] },
          ...{ isFamily: true, resolved: 'claude-small-2-1' },
        },
        {
          ...{ name: 'smallplan', label: 'smallplan', efforts: [] },
          resolved: 'claude-small-2-1',
        },
        { name: 'old', label: 'old', efforts: [], isFamily: true },
      ],
    });
    expect(fake.heard()).toEqual([
      {
        ...{ type: 'control_request', request_id: 'first' },
        request: { subtype: 'initialize' },
      },
    ]);
  });

  it('gets the text by its input, without tools, settings and a session', async () => {
    fake = claude([INIT, { type: 'assistant' }, RESULT]);
    const model = createClaudeModel(fake.options());
    expect(await model.write(ASKED, never)).toEqual({
      ...{ ok: true, value: 'fix: it' },
    });
    const [{ args, instructions } = { args: [], instructions: '' }] =
      fake.starts();
    expect(args.slice(0, -1)).toEqual([
      ...['-p', '--output-format', 'stream-json', '--verbose'],
      ...['--input-format', 'stream-json', '--tools', ''],
      ...['--disallowedTools', 'mcp__*', '--strict-mcp-config', '--safe-mode'],
      ...['--setting-sources', '', '--no-session-persistence'],
      ...['--model', 'default', '--effort', 'low', '--system-prompt-file'],
    ]);
    expect(instructions).toBe(ASKED.instructions);
    expect(fake.heard().at(-1)).toEqual({
      ...{ type: 'user', parent_tool_use_id: null, session_id: '' },
      message: { role: 'user', content: [{ type: 'text', text: ASKED.text }] },
    });
  });

  it.each(['\u2028', '\u2029', '\u0085', '\r'])(
    'may have a letter in its text that ends a line elsewhere: %j',
    async (letter) => {
      const result = `fix: one${letter}two`;
      fake = claude([INIT, { ...RESULT, result }]);
      const model = createClaudeModel(fake.options({ waitMs: 10_000 }));
      expect(await model.write(ASKED, never)).toEqual({
        ...{ ok: true, value: result },
      });
    },
  );

  it('chooses the model itself when none is named', async () => {
    fake = claude([INIT, RESULT]);
    const model = createClaudeModel(fake.options());
    await model.write({ instructions: 'a', text: 'b' }, never);
    const [start] = fake.starts();
    expect(start?.args).not.toContain('--model');
    expect(start?.args).not.toContain('--effort');
  });

  it.each([
    ['Opus', 'opus'],
    ['opus-5.5', 'claude-opus-5-5'],
    ['opus 5.0', 'claude-opus-5'],
    ['claude-opus-5-5', 'claude-opus-5-5'],
    ['opus[1m]', 'opus[1m]'],
  ])('takes %s for %s, and tells which model writes', async (model, name) => {
    fake = claude([{ ...INIT, model: 'claude-x-1' }, RESULT]);
    const told: string[] = [];
    const onModel = (one: string) => void told.push(one);
    const asked = { ...ASKED, model };
    await createClaudeModel(fake.options({ onModel })).write(asked, never);
    const { args = [] } = fake.starts()[0] ?? {};
    expect(args[args.indexOf('--model') + 1]).toBe(name);
    expect(told).toEqual(['claude-x-1']);
  });

  it('gets no text that is not wanted any more', async () => {
    fake = claude([INIT, RESULT]);
    const asked = { ...ASKED, isWanted: async () => false };
    expect(await createClaudeModel(fake.options()).write(asked, never)).toEqual(
      { ok: false, error: { kind: 'cancelled' } },
    );
    expect(JSON.stringify(fake.heard())).not.toContain('The change');
  });

  it('gets no text when it would use a key', async () => {
    fake = claude([INIT, RESULT], {
      account: { apiKeySource: '/login managed key' },
    });
    const model = createClaudeModel(fake.options());
    expect(await model.write(ASKED, never)).toEqual({
      ...{ ok: false, error: { kind: 'uses-key' } },
    });
    expect(JSON.stringify(fake.heard())).not.toContain('The change');
  });

  const wrong = (error: string, result: string) => [
    INIT,
    { type: 'assistant', error },
    { ...RESULT, is_error: true, result },
  ];
  it.each<[string, readonly object[], object]>([
    ['a tool', [{ ...INIT, tools: ['Bash'] }, RESULT], { kind: 'has-tools' }],
    [
      'a server of tools',
      [{ ...INIT, mcp_servers: [{}] }, RESULT],
      { kind: 'has-tools' },
    ],
    [
      'no word on its tools',
      [{ ...INIT, tools: undefined }, RESULT],
      { kind: 'has-tools' },
    ],
    [
      'a key after all',
      [{ ...INIT, apiKeySource: 'apiKeyHelper' }, RESULT],
      { kind: 'uses-key' },
    ],
    [
      'no sign-in',
      wrong('authentication_failed', 'Please run /login'),
      { kind: 'signed-out' },
    ],
    [
      'a spent limit',
      wrong('rate_limit', 'Resets at 3pm'),
      { kind: 'limited', words: 'Resets at 3pm' },
    ],
    [
      'another refusal',
      wrong('model_not_found', 'No such model'),
      { kind: 'failed', words: 'No such model' },
    ],
    [
      'an error without a text',
      [
        INIT,
        {
          ...{ type: 'result', subtype: 'error_during_execution' },
          ...{ is_error: true, errors: ['It broke'] },
        },
      ],
      { kind: 'failed', words: 'It broke' },
    ],
  ])('gives no text with %s', async (_, said, error) => {
    fake = claude(said);
    const model = createClaudeModel(fake.options());
    expect(await model.write(ASKED, never)).toEqual({ ok: false, error });
  });

  it('gives the words by which it refuses to begin', async () => {
    fake = claude([], { response: { subtype: 'error', error: 'Too old' } });
    const model = createClaudeModel(fake.options());
    const error = { kind: 'failed', words: 'Too old' };
    expect(await model.models(never)).toEqual({ ok: false, error });
    expect(await model.write(ASKED, never)).toEqual({ ok: false, error });
  });
});
