// filid:contract AC-text-model-openai
import { afterEach, describe, expect, it } from 'vitest';
import type { FakeAnswer } from '#core/tools/github/__tests__/helpers/fakeGithub';
import { createOpenaiModel } from '../lib/openai/createOpenaiModel';
import { never } from './helpers/fakeProgram';
import { fakeServer, KEY } from './helpers/fakeServer';

const ASKED = {
  ...{ model: 'gpt-1-one', effort: 'low', instructions: 'Say it well' },
  text: 'The change',
};
const said = (...content: readonly object[]) => ({ type: 'message', content });
const text = (words: string) => ({ type: 'output_text', text: words });
const response = (more: object = {}) => ({
  body: {
    status: 'completed',
    output: [
      { type: 'reasoning', summary: [] },
      ...[said(text('I look')), said(text('fix: '), text('it'))],
    ],
    ...more,
  },
});
const refused = (status: number, error: object) => ({
  ...{ status, body: { error: { message: 'Why', ...error } } },
});

describe('the server of OpenAI', () => {
  let server: Awaited<ReturnType<typeof fakeServer>>;
  afterEach(() => server.dispose());
  const write = async (answer: FakeAnswer, asked: object = {}) => {
    server = await fakeServer(() => answer);
    const model = createOpenaiModel(server.options());
    return model.write({ ...ASKED, ...asked }, never);
  };

  it('tells its models, the newest first, and nothing of their efforts', async () => {
    const data = [
      { id: 'old', created: 5 },
      { id: 'new', created: 9 },
      { created: 7 },
    ];
    server = await fakeServer(() => ({ body: { object: 'list', data } }));
    expect(await createOpenaiModel(server.options()).models(never)).toEqual({
      ok: true,
      value: [
        { name: 'new', label: 'new' },
        { name: 'old', label: 'old' },
      ],
    });
    expect(server.seen[0]).toMatchObject({ method: 'GET', path: '/v1/models' });
  });

  it('is asked for one text that is not stored, and gives the last message', async () => {
    expect(await write(response())).toEqual({ ok: true, value: 'fix: it' });
    expect(server.asked()).toEqual([
      {
        ...{
          model: 'gpt-1-one',
          instructions: 'Say it well',
          input: 'The change',
        },
        ...{ max_output_tokens: 16_000, store: false },
        reasoning: { effort: 'low' },
      },
    ]);
    expect(server.seen[0]).toMatchObject({
      ...{ method: 'POST', path: '/v1/responses' },
      headers: { authorization: `Bearer ${KEY}` },
    });
  });

  it('decides the effort when none is named, and is not asked without a model', async () => {
    await write(response(), { effort: undefined });
    expect(server.asked()[0]).not.toHaveProperty('reasoning');
    server.dispose();
    expect(await write(response(), { model: undefined })).toEqual({
      ...{ ok: false, error: { kind: 'unknown-model' } },
    });
    expect(server.seen).toEqual([]);
  });

  it.each<[string, FakeAnswer, object]>([
    [
      'half a text',
      response({
        status: 'incomplete',
        incomplete_details: { reason: 'max_output_tokens' },
      }),
      { kind: 'failed', words: 'max_output_tokens' },
    ],
    [
      'a failure in a good answer',
      response({ status: 'failed', error: { message: 'Broken' } }),
      { kind: 'failed', words: 'Broken' },
    ],
    [
      'a refusal',
      response({ output: [said({ type: 'refusal', refusal: 'Not this' })] }),
      { kind: 'failed', words: 'Not this' },
    ],
    ['a refused key', refused(401, {}), { kind: 'key-refused' }],
    [
      'no money or a limit',
      refused(429, { type: 'insufficient_quota' }),
      { kind: 'limited', words: 'Why' },
    ],
    ['no such model', refused(404, {}), { kind: 'unknown-model' }],
    [
      'a model that is not for this user',
      refused(403, { code: 'model_not_found' }),
      { kind: 'unknown-model' },
    ],
    [
      'a refused effort',
      refused(400, { param: 'reasoning.effort' }),
      { kind: 'refused-effort', words: 'Why' },
    ],
    [
      'another refusal',
      refused(400, { param: 'input' }),
      { kind: 'failed', words: 'Why' },
    ],
  ])('gives no text after %s', async (_, answer, error) => {
    expect(await write(answer)).toEqual({ ok: false, error });
  });
});
