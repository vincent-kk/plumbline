// filid:contract AC-git-write-stops
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hasAbility } from '#tools/__tests__/helpers/abilities';
import { leavesBehind } from '#tools/__tests__/helpers/leavesBehind';
import { installProgram } from '#tools/__tests__/helpers/installProgram';
import { isAlive } from '#tools/__tests__/helpers/isAlive';
import { needs } from '#tools/__tests__/helpers/needs';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { testWriter } from '#tools/__tests__/helpers/testWriter';
import type { WriteCall } from '../../types/writeCall';
import { hook, program } from './helpers/hook';

describe('the stop of a write', () => {
  let repository: TestRepository;
  let side: string;
  let merge: WriteCall;
  let started: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a', '1');
    repository.commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('b', '1');
    side = repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('c', '1');
    repository.commit('Two');
    merge = { form: 'merge', id: side, message: 'Merged' };
    started = repository.sibling('started');
  });
  afterEach(() => repository.dispose());

  /** What a made-up git does to tell that it runs. */
  const tellsStart = () =>
    `fs.writeFileSync(${JSON.stringify(started)}, String(process.pid));`;
  /** Waits until a made-up git has started and ended. */
  const gitEnded = () =>
    expect
      .poll(() => {
        const pid = fs.existsSync(started) && fs.readFileSync(started, 'utf8');
        return Boolean(pid) && !isAlive(Number(pid));
      })
      .toBe(true);

  /** Stops a call once the program in it has started. */
  const stopped = async (call: WriteCall, by: 'cancel' | 'force') => {
    const stop = new AbortController();
    const ended = testWriter().write(repository, call, { [by]: stop.signal });
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    stop.abort();
    return ended;
  };
  const fetchThatWaits = (): WriteCall => {
    const ssh = program(repository, 'ssh', `touch '${started}'; sleep 30`);
    repository.run(['config', 'core.sshCommand', ssh]);
    repository.run(['remote', 'add', 'o', 'ssh://host.invalid/r']);
    return { form: 'fetch', remote: 'o' };
  };

  it('by a cancel ends what talks to a remote', async () => {
    expect((await stopped(fetchThatWaits(), 'cancel')).kind).toBe('cancelled');
  });

  it('by a cancel leaves alone what changes the repository', async () => {
    hook(repository, 'pre-merge-commit', `touch '${started}'; sleep 1`);
    expect(await stopped(merge, 'cancel')).toMatchObject({ exitCode: 0 });
    expect(repository.text(['log', '-1', '--format=%s'])).toBe('Merged');
    expect(repository.text(['status', '--porcelain'])).toBe('');
  });

  it('by force ends that too, with what it leaves', async () => {
    hook(repository, 'pre-merge-commit', `touch '${started}'; sleep 30`);
    expect((await stopped(merge, 'force')).kind).toBe('forced');
    expect(repository.text(['status', '--porcelain'])).toBe('A  b');
    fs.rmSync(started);
    expect((await stopped(fetchThatWaits(), 'force')).kind).toBe('forced');
  });

  it('ends also what does not listen, before the repository is free', async () => {
    const alive = repository.sibling('alive');
    hook(
      ...([repository, 'pre-merge-commit'] as const),
      `exec >/dev/null 2>&1; trap '' TERM; touch '${started}'; while :; do date +%s%N > '${alive}'; sleep 0.1; done`,
    );
    const { writer } = testWriter();
    const target = repository.worktree();
    const stop = new AbortController();
    const first = writer.hold(target, (write) =>
      write(merge, { force: stop.signal }),
    );
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    stop.abort();
    // Where nobody can be asked to end, it is ended at once.
    const asked = hasAbility('signals') ? 1000 : 0;
    await new Promise((done) => setTimeout(done, asked));
    expect(await writer.hold(target, async () => 1)).toEqual({ held: false });
    expect(await first).toMatchObject({ value: { kind: 'forced' } });
    const last = fs.readFileSync(alive, 'utf8');
    await new Promise((done) => setTimeout(done, 500));
    expect(fs.readFileSync(alive, 'utf8')).toBe(last);
  });

  it('by a cancel ends what only makes objects', async () => {
    const gitPath = installProgram(
      repository.sibling('git'),
      `${tellsStart()} setTimeout(() => undefined, 30_000);`,
    );
    const stop = new AbortController();
    const call: WriteCall = { form: 'merge-title', id: side, name: 'side' };
    const stops = { cancel: stop.signal };
    const ended = testWriter({}, { gitPath }).write(repository, call, stops);
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    stop.abort();
    expect((await ended).kind).toBe('cancelled');
  });

  needs('signals').it(
    'is none when git did all the same what it was asked',
    async () => {
      const gitPath = installProgram(
        repository.sibling('git'),
        `process.on('SIGTERM', () => undefined); ${tellsStart()} setTimeout(() => undefined, 1000);`,
      );
      const stop = new AbortController();
      const { write } = testWriter({}, { gitPath });
      const ended = write(repository, merge, { force: stop.signal });
      await expect.poll(() => fs.existsSync(started)).toBe(true);
      stop.abort();
      expect(await ended).toMatchObject({ kind: 'exited', exitCode: 0 });
    },
  );

  needs('signals').it(
    'gives how git ended also when this process hears of it late',
    async () => {
      const gitPath = installProgram(
        repository.sibling('git'),
        `process.on('SIGTERM', () => setTimeout(() => { console.log('told'); console.error('why'); process.exit(); }, 100));
      ${tellsStart()} setTimeout(() => undefined, 30_000);`,
      );
      const stop = new AbortController();
      const { write } = testWriter({}, { gitPath });
      const ended = write(repository, merge, { force: stop.signal });
      await expect.poll(() => fs.existsSync(started)).toBe(true);
      // Busy while git ends, just before the stop looks at the group for the second time.
      const cell = new Int32Array(new SharedArrayBuffer(4));
      setTimeout(() => Atomics.wait(cell, 0, 0, 800), 25);
      stop.abort();
      const end = await ended;
      const text = expect.stringContaining('why\n');
      expect(end).toMatchObject({ kind: 'exited', exitCode: 0, text });
      expect('stdout' in end && Buffer.from(end.stdout).toString()).toBe(
        'told\n',
      );
    },
  );

  it('that came after git had ended leaves alone what a hook left behind', async () => {
    const late = repository.sibling('late');
    const writes = `setTimeout(() => require('node:fs').writeFileSync(${JSON.stringify(late)}, ''), 1000)`;
    const gitPath = installProgram(
      repository.sibling('git'),
      `${leavesBehind(writes)} ${tellsStart()} process.exitCode = 3;`,
    );
    const stop = new AbortController();
    const { write } = testWriter({}, { gitPath });
    const ended = write(repository, merge, { force: stop.signal });
    await gitEnded();
    // Its output may stay open for longer than this.
    await new Promise((done) => setTimeout(done, 60));
    stop.abort();
    expect(await ended).toMatchObject({ kind: 'exited', exitCode: 3 });
    await expect.poll(() => fs.existsSync(late)).toBe(true);
  });

  it('that came after git had ended leaves that alone also where its output is a pipe', async () => {
    const late = repository.sibling('late');
    const writes = `setTimeout(() => require('node:fs').writeFileSync(${JSON.stringify(late)}, ''), 1000)`;
    const gitPath = installProgram(
      repository.sibling('git'),
      `${leavesBehind(writes)} ${tellsStart()} process.exitCode = 3;`,
    );
    const stop = new AbortController();
    const { write } = testWriter({}, { gitPath });
    const fetch = { form: 'fetch', remote: 'o' } as const;
    const ended = write(repository, fetch, { cancel: stop.signal });
    await gitEnded();
    // The program that it left holds the pipe for longer than the call waits for that.
    await new Promise((done) => setTimeout(done, 100));
    stop.abort();
    expect(await ended).toMatchObject({ kind: 'exited', exitCode: 3 });
    await expect.poll(() => fs.existsSync(late)).toBe(true);
  });

  it('that came before the start changes nothing', async () => {
    const force = AbortSignal.abort();
    const before = repository.head();
    const end = await testWriter().write(repository, merge, { force });
    expect(end.kind).toBe('forced');
    expect(repository.head()).toBe(before);
  });

  needs('signals').it('by somebody else is told apart', async () => {
    hook(repository, 'pre-merge-commit', 'kill -KILL "$PPID"');
    const end = await testWriter().write(repository, merge);
    expect(end.kind).toBe('killed');
  });
});
