// filid:contract AC-text-model-anthropic
import { afterEach, describe, expect, it } from 'vitest';
import type { FakeAnswer } from '#core/tools/github/__tests__/helpers/fakeGithub';
import { createAnthropicModel } from '../lib/anthropic/createAnthropicModel';
import { never } from './helpers/fakeProgram';
import { fakeServer, KEY } from './helpers/fakeServer';

const ASKED = {
  ...{ model: 'claude-one-1', effort: 'low', instructions: 'Say it well' },
  text: 'The change',
};
const can = (supported: boolean) => ({ supported });
const message = (more: object = {}) => ({
  body: {
    content: [
      { type: 'thinking', thinking: 'Hm' },
      ...[
        { type: 'text', text: 'fix: ' },
        { type: 'text', text: 'it' },
      ],
    ],
    ...{ stop_reason: 'end_turn', ...more },
  },
});
const refused = (status: number, type: string, words = 'Why') => ({
  ...{ status, body: { type: 'error', error: { type, message: words } } },
});

describe('the server of Anthropic', () => {
  let server: Awaited<ReturnType<typeof fakeServer>>;
  afterEach(() => server.dispose());
  const write = async (answer: FakeAnswer, asked: object = {}) => {
    server = await fakeServer(() => answer);
    const model = createAnthropicModel(server.options());
    return model.write({ ...ASKED, ...asked }, never);
  };

  it('tells its models on every page, with their efforts from the least to the most', async () => {
    const effort = {
      ...{ supported: true, high: can(true), low: can(true) },
      ...{ max: can(false), medium: can(true), xhigh: null, other: can(true) },
    };
    const pages = [
      {
        data: [
          { id: 'one', display_name: 'One', capabilities: { effort } },
          { id: 'two', capabilities: null },
        ],
        ...{ has_more: true, last_id: 'two' },
      },
      {
        data: [
          {
            ...{ id: 'three', display_name: 'Three' },
            capabilities: { effort: { supported: false, low: can(false) } },
          },
          { display_name: 'No name' },
        ],
        has_more: false,
      },
    ];
    server = await fakeServer((_, at) => ({ body: pages[at] }));
    const found = await createAnthropicModel(server.options()).models(never);
    expect(found).toEqual({
      ok: true,
      value: [
        {
          ...{ name: 'one', label: 'One' },
          efforts: ['low', 'medium', 'high', 'other'],
        },
        // Nobody says what this one takes.
        { name: 'two', label: 'two' },
        { name: 'three', label: 'Three', efforts: [] },
      ],
    });
    expect(server.seen.map(({ method, path }) => [method, path])).toEqual([
      ['GET', '/v1/models?limit=1000'],
      ['GET', '/v1/models?limit=1000&after_id=two'],
    ]);
  });

  it('lists very many, and waits no longer for all pages than for one', async () => {
    const data = Array.from({ length: 300_000 }, () => ({ id: 'one' }));
    server = await fakeServer((_, at) =>
      at === 0
        ? { body: { data } }
        : { body: { data: [], has_more: true, last_id: 'x' }, afterMs: 60 },
    );
    const many = await createAnthropicModel(server.options()).models(never);
    expect(many.ok && many.value.length).toBe(data.length);
    const model = createAnthropicModel(server.options({ waitMs: 200 }));
    expect(await model.models(never)).toEqual({
      ...{ ok: false, error: { kind: 'no-answer' } },
    });
  });

  it('is asked for one text, and gives it without the thinking', async () => {
    expect(await write(message())).toEqual({ ok: true, value: 'fix: it' });
    expect(server.asked()).toEqual([
      {
        ...{ model: 'claude-one-1', max_tokens: 16_000, system: 'Say it well' },
        messages: [{ role: 'user', content: 'The change' }],
        output_config: { effort: 'low' },
      },
    ]);
    expect(server.seen[0]).toMatchObject({
      ...{ method: 'POST', path: '/v1/messages' },
      headers: {
        ...{
          authorization: `Bearer ${KEY}`,
          'content-type': 'application/json',
        },
        'anthropic-version': '2026-10-21',
      },
    });
  });

  it('decides the effort when none is named, and is not asked without a model', async () => {
    await write(message(), { effort: undefined });
    expect(server.asked()[0]).not.toHaveProperty('output_config');
    server.dispose();
    expect(await write(message(), { model: undefined })).toEqual({
      ...{ ok: false, error: { kind: 'unknown-model' } },
    });
    expect(server.seen).toEqual([]);
  });

  it.each<[string, FakeAnswer, object]>([
    [
      'half a text',
      message({ stop_reason: 'max_tokens' }),
      { kind: 'failed', words: 'stop_reason: max_tokens' },
    ],
    [
      'a refusal',
      message({
        stop_reason: 'refusal',
        stop_details: { type: 'refusal', explanation: 'Not this' },
      }),
      { kind: 'failed', words: 'Not this' },
    ],
    [
      'a refused key',
      refused(401, 'authentication_error'),
      { kind: 'key-refused' },
    ],
    [
      'no money',
      refused(402, 'billing_error'),
      { kind: 'limited', words: 'Why' },
    ],
    [
      'a limit',
      refused(429, 'rate_limit_error'),
      { kind: 'limited', words: 'Why' },
    ],
    [
      'no such model',
      refused(404, 'not_found_error'),
      { kind: 'unknown-model' },
    ],
    [
      'a refused effort',
      refused(400, 'invalid_request_error', 'output_config.effort: no'),
      { kind: 'refused-effort', words: 'output_config.effort: no' },
    ],
    [
      'another refusal',
      refused(400, 'invalid_request_error', 'Too long'),
      { kind: 'failed', words: 'Too long' },
    ],
    [
      'a page of somebody between',
      { status: 503, body: '<html>' },
      { kind: 'failed', words: 'HTTP 503' },
    ],
  ])('gives no text after %s', async (_, answer, error) => {
    expect(await write(answer)).toEqual({ ok: false, error });
  });
});
