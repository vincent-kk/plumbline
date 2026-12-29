// filid:contract AC-text-model-keys
import { afterEach, describe, expect, it } from 'vitest';
import { silentProxy } from '#core/tools/https-request/__tests__/helpers/silentProxy';
import { createAnthropicModel } from '../lib/anthropic/createAnthropicModel';
import { createOpenaiModel } from '../lib/openai/createOpenaiModel';
import type { KeyOptions } from '../types/keyOptions';
import { never } from './helpers/fakeProgram';
import { fakeServer, KEY } from './helpers/fakeServer';

const ASKED = {
  model: 'claude-one-1',
  instructions: 'Say it',
  text: 'The change',
};

describe.each([
  ['Anthropic', createAnthropicModel],
  ['OpenAI', createOpenaiModel],
])('a key of %s', (_, create) => {
  const servers: Awaited<ReturnType<typeof fakeServer>>[] = [];
  const start = async (...asked: Parameters<typeof fakeServer>) => {
    const server = await fakeServer(...asked);
    servers.push(server);
    return server;
  };
  afterEach(() => servers.splice(0).forEach((one) => one.dispose()));
  const both = (options: KeyOptions, signal = never) => {
    const model = create(options);
    return Promise.all([model.models(signal), model.write(ASKED, signal)]);
  };
  const twice = (error: object) => [
    ...[
      { ok: false, error },
      { ok: false, error },
    ],
  ];

  it('is in one header, and in nothing that comes back', async () => {
    const message = `The key ${KEY} may not do this`;
    const server = await start(() => ({
      ...{ status: 403, body: { error: { message } } },
    }));
    const words = 'The key *** may not do this';
    expect(await both(server.options())).toEqual(
      twice({ kind: 'failed', words }),
    );
    expect(server.seen).toHaveLength(2);
    for (const { body, headers, path } of server.seen) {
      const holding = Object.entries(headers).filter(([, value]) =>
        String(value).includes(KEY),
      );
      expect(holding).toEqual([['authorization', `Bearer ${KEY}`]]);
      expect(path + body).not.toContain(KEY);
    }
  });

  it('is hidden in all that an answer says, also where that is cut', async () => {
    const say = (more: object) => ({ body: { status: 'failed', ...more } });
    const listed = { data: [{ id: KEY, display_name: KEY }] };
    const long = { message: `${'word '.repeat(98)}${KEY}` };
    const details = { explanation: `No ${KEY}` };
    const error = { message: `No ${KEY}` };
    const answers = [
      say(listed),
      say({ stop_reason: 'refusal', stop_details: details, error }),
      ...[
        { status: 403, body: { error: long } },
        { status: 403, body: { error: long } },
      ],
    ];
    const server = await start((path, index) =>
      index > 1 ? answers[2]! : answers[path.startsWith('/v1/models') ? 0 : 1]!,
    );
    const [models, text] = await both(server.options());
    expect(models).toEqual({
      ...{ ok: true, value: [{ name: '***', label: '***' }] },
    });
    expect(text).toEqual({
      ...{ ok: false, error: { kind: 'failed', words: 'No ***' } },
    });
    const words = `${'word '.repeat(98)}***`;
    expect(await both(server.options())).toEqual(
      twice({ kind: 'failed', words }),
    );
  });

  it('is sent to no other server, and after no redirect', async () => {
    const other = await start(() => ({}));
    const server = await start(() => ({
      ...{ status: 307, headers: { location: other.origin } },
    }));
    expect(await both(server.options())).toEqual(
      twice({ kind: 'failed', words: 'HTTP 307' }),
    );
    expect(other.seen).toEqual([]);
    // A test can name a server of this machine only.
    const ends = await both(server.options({ server: 'https://a.invalid' }));
    expect(ends).toEqual(twice({ kind: 'unreachable', code: 'ERR_NOT_LOCAL' }));
  });

  it.each(['', 'two words', 'line\nend', '키'])(
    'is not sent when no header can hold it: %j',
    async (key) => {
      const server = await start(() => ({}));
      expect(await both(server.options({ key }))).toEqual(
        twice({ kind: 'key-refused' }),
      );
      expect(server.seen).toEqual([]);
    },
  );

  it('waits no longer than it may, and ends at the signal', async () => {
    const server = await start(() => 'never');
    expect(await both(server.options({ waitMs: 50 }))).toEqual(
      twice({ kind: 'no-answer' }),
    );
    const stop = new AbortController();
    const asked = both(server.options(), stop.signal);
    await expect.poll(() => server.seen.length).toBe(4);
    stop.abort();
    expect(await asked).toEqual(twice({ kind: 'cancelled' }));
    expect(await both(server.options(), stop.signal)).toEqual(
      twice({ kind: 'cancelled' }),
    );
    expect(server.seen).toHaveLength(4);
  });

  it('waits no longer behind a proxy that gives no connection', async () => {
    const server = await start(() => 'never');
    const proxy = silentProxy();
    try {
      expect(await both(server.options({ waitMs: 50 }))).toEqual(
        twice({ kind: 'no-answer' }),
      );
      const stop = new AbortController();
      const asked = both(server.options(), stop.signal);
      stop.abort();
      expect(await asked).toEqual(twice({ kind: 'cancelled' }));
    } finally {
      proxy.dispose();
    }
  });

  it('tells of a server that is not there, and of an answer that is no list', async () => {
    const server = await start(() => ({ body: '[]' }));
    const [listed] = await both(server.options());
    expect(listed).toEqual({
      ...{ ok: false, error: { kind: 'failed', words: 'HTTP 200' } },
    });
    for (const body of [{}, { data: {} }]) {
      const odd = await start(() => ({ body }));
      expect((await both(odd.options()))[0]).toEqual({
        ok: false,
        error: { kind: 'failed', words: 'The answer has no list of models.' },
      });
    }
    // Nothing listens on port 1.
    const nowhere = server.options({ server: 'http://127.0.0.1:1' });
    expect(await both(nowhere)).toEqual(
      twice({ kind: 'unreachable', code: 'ECONNREFUSED' }),
    );
  });
});
