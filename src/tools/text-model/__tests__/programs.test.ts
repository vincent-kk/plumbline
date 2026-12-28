// filid:contract AC-text-model-programs
import * as fs from 'node:fs';
import * as path from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClaudeModel } from '../lib/claude/createClaudeModel';
import { createCodexModel } from '../lib/codex/createCodexModel';
import { fakeProgram, never } from './helpers/fakeProgram';

const MODELS = `say({ type: 'control_response', response: { subtype: 'success', response: { models: [{ value: 'a-1' }] } } });`;
const FOUND = { ok: true, value: [{ name: 'a-1', label: 'a-1', efforts: [] }] };

/** What a program begins with that does not listen when it is asked to end. */
const DEAF = `['SIGTERM', 'SIGHUP'].forEach((signal) => process.on(signal, () => undefined));`;

describe('the program that asks a model', () => {
  let fake: ReturnType<typeof fakeProgram>;
  afterEach(() => fake.dispose());

  it('is the one that the user named, or the first one that is found', async () => {
    fake = fakeProgram('claude', MODELS);
    const elsewhere = fake.install(fake.file('elsewhere'));
    const nowhere = { environment: { PATH: fake.file('nowhere') } };
    const list = (extra: Parameters<typeof fake.options>[0]) =>
      createClaudeModel(fake.options(extra)).models(never);
    const missing = { ok: false, error: { kind: 'not-found' } };
    expect(await list({ path: fake.file('none') })).toEqual(missing);
    expect(await list(nowhere)).toEqual(missing);
    expect(fake.starts()).toHaveLength(0);
    expect(await list({ path: elsewhere })).toEqual(FOUND);
    const fixedPaths = [fake.file('none'), elsewhere];
    expect(await list({ ...nowhere, fixedPaths })).toEqual(FOUND);
  });

  it('gets no key, no other address and nothing of an outer claude', async () => {
    fake = fakeProgram('claude', MODELS);
    fake.install(path.join(fake.bin, 'codex'));
    const { environment } = fake.options();
    const kept = { HOME: '/home', CLAUDE_CONFIG_DIR: '/c', LANG: 'C' };
    const options = fake.options({
      environment: {
        ...{ ...environment, ...kept, EMPTY: undefined },
        ...{ ANTHROPIC_API_KEY: 'k', ANTHROPIC_AUTH_TOKEN: 'k' },
        ...{ ANTHROPIC_BASE_URL: 'k', CLAUDECODE: 'k' },
        ...{ OPENAI_API_KEY: 'k', CODEX_API_KEY: 'k' },
        OPENAI_BASE_URL: 'https://elsewhere.invalid',
      },
    });
    await createClaudeModel(options).models(never);
    // This one does not know what is said to it, and answers never.
    const stop = new AbortController();
    const asked = createCodexModel(options).models(stop.signal);
    await vi.waitFor(() => expect(fake.starts()).toHaveLength(2));
    stop.abort();
    await asked;
    const [claude, codex] = fake.starts().map((one) => one.environment);
    expect(claude).toMatchObject(kept);
    const names = (all: object = {}) =>
      Object.keys(all).filter((name) =>
        /ANTHROPIC|CLAUDE|OPENAI|CODEX/.test(name),
      );
    expect(names(claude).toSorted()).toEqual([
      ...['CLAUDE_CONFIG_DIR', 'CODEX_API_KEY', 'OPENAI_API_KEY'],
      'OPENAI_BASE_URL',
    ]);
    expect(names(codex).filter((name) => /OPENAI|CODEX/.test(name))).toEqual(
      [],
    );
  });

  it('is told by the variables of the user to send nothing of its own', async () => {
    fake = fakeProgram('claude', MODELS);
    const { environment } = fake.options();
    const off = {
      ...{ CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '0', DO_NOT_TRACK: '1' },
      ...{ DISABLE_TELEMETRY: '1', DISABLE_ERROR_REPORTING: '1' },
    };
    const options = fake.options({ environment: { ...environment, ...off } });
    await createClaudeModel(options).models(never);
    await createClaudeModel(fake.options()).models(never);
    const [told, untold] = fake.starts().map((one) => one.environment);
    expect(told).toMatchObject(off);
    Object.keys(off).forEach((name) => expect(untold).not.toHaveProperty(name));
  });

  it('runs in an empty folder, which is gone afterwards', async () => {
    fake = fakeProgram('claude', MODELS);
    await createClaudeModel(fake.options()).models(never);
    const [start] = fake.starts();
    expect(start?.found).toEqual([]);
    const folder = path.dirname(start?.folder ?? '');
    expect(path.basename(folder)).toMatch(/^plumbline-model-/);
    await vi.waitFor(() => expect(fs.existsSync(folder)).toBe(false));
  });

  it('may end its lines as Windows does', async () => {
    const line = MODELS.replace('say(', 'JSON.stringify(').replace(/;$/, '');
    fake = fakeProgram('claude', `process.stdout.write(${line} + '\\r\\n');`);
    expect(await createClaudeModel(fake.options()).models(never)).toEqual(
      FOUND,
    );
  });

  it('is not started for a signal that came before', async () => {
    fake = fakeProgram('claude', MODELS);
    const model = createClaudeModel(fake.options());
    expect(await model.models(AbortSignal.abort())).toEqual({
      ...{ ok: false, error: { kind: 'cancelled' } },
    });
    expect(fake.starts()).toHaveLength(0);
  });

  it('that ends early is told by its last words', async () => {
    fake = fakeProgram('claude', '');
    const gone = `console.error("unknown option '--safe-mode'"); process.exitCode = 1;`;
    const file = fake.install(fake.file('old'), gone);
    const model = createClaudeModel(fake.options({ path: file }));
    const text = 'x'.repeat(200_000);
    expect(await model.write({ instructions: '', text }, never)).toEqual({
      ok: false,
      error: { kind: 'failed', words: "unknown option '--safe-mode'" },
    });
  });

  it('that writes a line without an end is not read on, and is ended', async () => {
    fake = fakeProgram('claude', '');
    const ended = fake.file('ended');
    // It ends because nobody reads any more: it does not listen when it is asked to end.
    const flood = `${DEAF}
      const end = () => fs.writeFileSync(${JSON.stringify(ended)}, 'x');
      process.stdout.once('error', end);
      const more = (error) => error ?? process.stdout.write('x'.repeat(65_536), more);
      more();`;
    const file = fake.install(fake.file('flood'), flood);
    // Too much ends it, and not the time that it may take.
    const model = createClaudeModel(
      fake.options({ path: file, waitMs: 600_000 }),
    );
    expect(await model.models(never)).toEqual({
      ...{ ok: false, error: { kind: 'failed', words: '' } },
    });
    await vi.waitFor(() => expect(fs.existsSync(ended)).toBe(true));
  });

  describe('that does not answer', () => {
    const WAIT_MS = 600_000;
    /** It starts another one, and each writes a line again and again as long as it lives. */
    const beating = (first: string) => {
      const beat = `${first} setInterval(() => require('node:fs').appendFileSync(process.env.BEAT, 'x'), 50);`;
      return `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(beat)}], { stdio: 'inherit' });
        ${beat}`;
    };
    const begin = (first: string) => {
      fake = fakeProgram('claude', '');
      const beat = fake.file('beat');
      const size = () => (fs.existsSync(beat) ? fs.statSync(beat).size : 0);
      const { environment } = fake.options();
      const options = fake.options({
        ...{
          path: fake.install(fake.file('hang'), beating(first)),
          waitMs: WAIT_MS,
        },
        environment: { ...environment, BEAT: beat },
      });
      const isStill = async () => {
        const before = size();
        await new Promise((done) => setTimeout(done, 400));
        return size() === before;
      };
      return { isStill, model: createClaudeModel(options), size };
    };

    it('is ended after its time, with what it started', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const { isStill, model, size } = begin('');
      const asked = model.models(never);
      try {
        // One that never ran would prove nothing.
        await vi.waitFor(() => expect(size()).toBeGreaterThan(0));
        vi.advanceTimersByTime(WAIT_MS);
      } finally {
        vi.useRealTimers();
      }
      expect(await asked).toEqual({
        ...{ ok: false, error: { kind: 'no-answer' } },
      });
      await vi.waitFor(async () => expect(await isStill()).toBe(true));
    });

    it('is ended by the signal, at once for the caller and also when it does not listen', async () => {
      const { isStill, model, size } = begin(DEAF);
      const stop = new AbortController();
      const asked = model.models(stop.signal);
      await vi.waitFor(() => expect(size()).toBeGreaterThan(0));
      stop.abort();
      // The answer is there before anything else has its turn, such as the end of the program.
      expect(await Promise.race([asked, nextTurn('late')])).toEqual({
        ...{ ok: false, error: { kind: 'cancelled' } },
      });
      await vi.waitFor(async () => expect(await isStill()).toBe(true));
    });
  });
});
