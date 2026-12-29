// filid:contract AC-text-model-names
import { afterEach, describe, expect, it } from 'vitest';
import type { FakeAnswer } from '#core/tools/github/__tests__/helpers/fakeGithub';
import { createAnthropicModel } from '../lib/anthropic/createAnthropicModel';
import { createOpenaiModel } from '../lib/openai/createOpenaiModel';
import { never } from './helpers/fakeProgram';
import { fakeServer } from './helpers/fakeServer';

const ASKED = { instructions: 'Say it', text: 'The change' };
const WRITTEN = {
  ...{ stop_reason: 'end_turn', status: 'completed', model: 'the-one-used' },
  content: [{ type: 'text', text: 'fix: it' }],
  output: [
    { type: 'message', content: [{ type: 'output_text', text: 'fix: it' }] },
  ],
};

describe.each([
  {
    ...{ maker: 'Anthropic', create: createAnthropicModel },
    ...{ older: 'claude-opus-5-9', newer: 'claude-opus-5-10' },
    missing: 'claude-opus-4-1',
  },
  {
    ...{ maker: 'OpenAI', create: createOpenaiModel },
    ...{ older: 'gpt-5.9-opus', newer: 'gpt-5.10-opus' },
    missing: 'gpt-4.1-opus',
  },
])('a family at the server of $maker', ({ create, missing, newer, older }) => {
  let server: Awaited<ReturnType<typeof fakeServer>>;
  afterEach(() => server.dispose());
  const start = async (names: string[], written: FakeAnswer) => {
    server = await fakeServer((path) =>
      path.startsWith('/v1/models')
        ? { body: { data: names.map((id) => ({ id })) } }
        : written,
    );
  };
  const askedFor = () =>
    server
      .asked()
      .filter((_, at) => server.seen[at]?.method === 'POST')
      .map(({ model }) => model);

  it('is its newest model at each text, without a change of its name', async () => {
    const names = [older];
    await start(names, { body: WRITTEN });
    const told: string[] = [];
    const onModel = (name: string) => void told.push(name);
    const model = create(server.options({ onModel }));
    const write = (name: string) =>
      model.write({ ...ASKED, model: name }, never);
    expect(await write('opus')).toEqual({ ok: true, value: 'fix: it' });
    names.push(newer);
    await write('Opus');
    await write('opus-5.9');
    expect(askedFor()).toEqual([older, newer, older]);
    expect(told).toEqual(Array(3).fill('the-one-used'));
  });

  it('is told to be missing in a version that there is not', async () => {
    await start([older], { status: 404, body: { error: {} } });
    const model = create(server.options());
    expect(await model.write({ ...ASKED, model: 'opus-4.1' }, never)).toEqual({
      ...{ ok: false, error: { kind: 'unknown-model' } },
    });
    expect(askedFor()).toEqual([missing]);
  });

  it('needs no list for a whole name', async () => {
    await start([newer], { body: WRITTEN });
    const model = create(server.options());
    await model.write({ ...ASKED, model: older }, never);
    expect(server.seen.map(({ method }) => method)).toEqual(['POST']);
  });

  it('gets no text that is not wanted any more once the list came', async () => {
    await start([newer], { body: WRITTEN });
    const isWanted = async () => false;
    const model = create(server.options());
    expect(
      await model.write({ ...ASKED, model: 'opus', isWanted }, never),
    ).toEqual({ ok: false, error: { kind: 'cancelled' } });
    expect(askedFor()).toEqual([]);
  });

  it('has one limit of time for the list and the text', async () => {
    server = await fakeServer((path) => ({
      body: path.startsWith('/v1/models') ? { data: [{ id: newer }] } : WRITTEN,
      afterMs: 300,
    }));
    const late = { ok: false, error: { kind: 'no-answer' } };
    const model = create(server.options({ waitMs: 450 }));
    const asked = { ...ASKED, model: 'opus' };
    expect(await model.write(asked, never)).toEqual(late);
    server.dispose();
    server = await fakeServer(() => 'never');
    const waiting = create(server.options({ waitMs: 50 }));
    expect(await waiting.write(asked, never)).toEqual(late);
  });
});
