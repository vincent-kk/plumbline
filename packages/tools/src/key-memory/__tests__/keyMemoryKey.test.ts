// filid:contract AC-key-memory-key
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { createKeyMemory } from '../lib/memory/createKeyMemory';

const bytes = (text: string) => Uint8Array.from(Buffer.from(text));
const OPTIONS = '-w -M';

describe('createKeyMemory keys', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const seeded = () => {
    repository = TestRepository.create();
    repository.write('a.txt', 'a\n');
    const first = repository.commit('add a');
    repository.write('b.txt', 'b\n');
    const second = repository.commit('add b');
    return { first, second, wt: repository.worktree() };
  };

  it('builds the key from the last changing commit, path, options, hashes and version', async () => {
    const { first, second, wt } = seeded();
    const runner = testRunner();
    const version = await runner.version();
    const key = await createKeyMemory(runner).keyFor(
      wt,
      bytes('a.txt'),
      second,
      OPTIONS,
    );
    expect(key).toEqual({
      ok: true,
      value: {
        commit: first,
        path: bytes('a.txt'),
        options: OPTIONS,
        shallowHash: '',
        graftsHash: '',
        gitVersion: version.ok && version.value,
      },
    });
  });

  it('has no key for an untracked path', async () => {
    const { second, wt } = seeded();
    repository.write('loose.txt', 'loose\n');
    const key = await createKeyMemory(testRunner()).keyFor(
      wt,
      bytes('loose.txt'),
      second,
      OPTIONS,
    );
    expect(key).toEqual({ ok: false, error: { kind: 'no-key' } });
  });

  it.each([
    ['the move of `HEAD` is read', '--first-parent'],
    ['the files of git are looked for', '--git-path'],
    ['the last change is looked for', '-1'],
  ])('gives up while %s, and leaves nothing wrong behind', async (_, word) => {
    const { first, second, wt } = seeded();
    const { runner } = countingRunner();
    let hangs = false;
    let ended = 0;
    const memory = createKeyMemory({
      ...runner,
      run: (at, args, options) =>
        hangs && args.includes(word)
          ? new Promise((done) =>
              options?.signal?.addEventListener('abort', () => {
                ended += 1;
                done({ ok: false, error: { kind: 'cancelled' } });
              }),
            )
          : runner.run(at, args, options),
    });
    const keyAt = (head: string, signal?: AbortSignal) =>
      memory.keyFor(wt, bytes('a.txt'), head, OPTIONS, signal);
    if (word === '--first-parent') {
      await keyAt(first);
    }
    hangs = true;
    const closed = [new AbortController(), new AbortController()];
    const asked = closed.map(({ signal }) => keyAt(second, signal));
    await new Promise((done) => setTimeout(done, 300));
    // The one that came later gives up first, while the other still waits for the same.
    for (const at of [1, 0]) {
      closed[at]?.abort();
      expect(await asked[at]).toEqual({
        ...{ ok: false, error: { kind: 'cancelled' } },
      });
    }
    expect(ended).toBeGreaterThan(0);
    hangs = false;
    expect(await keyAt(second)).toMatchObject({
      ...{ ok: true, value: { commit: first } },
    });
  });

  it('has a key for whoever asks in the moment in which another gives up', async () => {
    const { first, second, wt } = seeded();
    const { runner } = countingRunner();
    for (let turns = 0; turns < 16; turns++) {
      const memory = createKeyMemory(runner);
      const late = new AbortController();
      const ask = (signal?: AbortSignal) =>
        memory.keyFor(wt, bytes('a.txt'), second, OPTIONS, signal);
      const given = ask(late.signal);
      // The files of git are looked for by then.
      await new Promise((done) => setImmediate(done));
      late.abort();
      for (let turn = 0; turn < turns; turn++) {
        await Promise.resolve();
      }
      const asked = ask();
      expect((await given).ok).toBe(false);
      expect(await asked, `after ${turns} turns`).toMatchObject({
        ...{ ok: true, value: { commit: first } },
      });
    }
  });

  it('asks git once for a remembered path, whatever the options', async () => {
    const { first, second, wt } = seeded();
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    const again = await memory.keyFor(wt, bytes('a.txt'), second, '-w');
    expect(again).toMatchObject({
      ok: true,
      value: { commit: first, options: '-w' },
    });
    expect(calls.filter((call) => call[1] === 'rev-list')).toHaveLength(1);
  });

  it('reads the shallow and grafts hashes for every key and forgets commits when they change', async () => {
    const { second, wt } = seeded();
    const { runner, calls } = countingRunner();
    const memory = createKeyMemory(runner);
    await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    const shallow = `${second}\n`;
    const grafts = `${second}\n`;
    fs.writeFileSync(path.join(wt.gitDir, 'shallow'), shallow);
    fs.mkdirSync(path.join(wt.gitDir, 'info'), { recursive: true });
    fs.writeFileSync(path.join(wt.gitDir, 'info/grafts'), grafts);
    const sha256 = (text: string) =>
      crypto.createHash('sha256').update(text).digest('hex');
    const after = await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    expect(after).toMatchObject({
      ok: true,
      value: { shallowHash: sha256(shallow), graftsHash: sha256(grafts) },
    });
    expect(
      calls.filter((call) => call[1] === 'rev-list' && call[2] === '-1'),
    ).toHaveLength(2);
  });

  it('reads the hashes again after a failed read, without a reset', async () => {
    const { second, wt } = seeded();
    const grafts = path.join(wt.gitDir, 'info/grafts');
    fs.mkdirSync(grafts, { recursive: true });
    const memory = createKeyMemory(testRunner());
    await expect(
      memory.keyFor(wt, bytes('a.txt'), second, OPTIONS),
    ).rejects.toThrow();
    fs.rmSync(grafts, { recursive: true });
    expect(
      await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS),
    ).toMatchObject({ ok: true });
  });

  it('does not keep a last changing commit that was looked up across a reset', async () => {
    const { second, wt } = seeded();
    const { runner, calls } = countingRunner();
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let reach: () => void = () => {};
    const reached = new Promise<void>((resolve) => {
      reach = resolve;
    });
    const slow: typeof runner = {
      ...runner,
      run: async (target, args, options) => {
        if (args[0] === 'rev-list' && args[1] === '-1') {
          reach();
          await held;
        }
        return runner.run(target, args, options);
      },
    };
    const memory = createKeyMemory(slow);
    const pending = memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    await reached;
    memory.reset(wt);
    release();
    await pending;
    await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    expect(
      calls.filter((call) => call[1] === 'rev-list' && call[2] === '-1'),
    ).toHaveLength(2);
  });

  it('forgets what a worktree remembers when the git version changes', async () => {
    const { first, second, wt } = seeded();
    const { runner: counted, calls } = countingRunner();
    let version = '2.56.1';
    const runner = {
      ...counted,
      version: async () => ({ ok: true as const, value: version }),
    };
    const memory = createKeyMemory(runner);
    await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    memory.mask(wt, bytes('a.txt'), second, memory.maskEra(wt));
    const before = calls.length;
    version = '2.57.0';
    const again = await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    expect(again).toMatchObject({
      ok: true,
      value: { commit: first, gitVersion: '2.57.0' },
    });
    expect(calls.length).toBeGreaterThan(before);
    expect(memory.isMasked(wt, bytes('a.txt'), second)).toBe(false);
  });

  it.each([['shallow'], ['info/grafts']])(
    'ends the masks of a worktree when its %s file changes',
    async (name) => {
      const { second, wt } = seeded();
      const memory = createKeyMemory(countingRunner().runner);
      await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
      memory.mask(wt, bytes('a.txt'), second, memory.maskEra(wt));
      const file = path.join(wt.gitDir, name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${second}\n`);
      await memory.keyFor(wt, bytes('b.txt'), second, OPTIONS);
      expect(memory.isMasked(wt, bytes('a.txt'), second)).toBe(false);
    },
  );

  it('ends the masks of a worktree on a reset', async () => {
    const { second, wt } = seeded();
    const memory = createKeyMemory(countingRunner().runner);
    await memory.keyFor(wt, bytes('a.txt'), second, OPTIONS);
    memory.mask(wt, bytes('a.txt'), second, memory.maskEra(wt));
    memory.reset(wt);
    expect(memory.isMasked(wt, bytes('a.txt'), second)).toBe(false);
  });
});
