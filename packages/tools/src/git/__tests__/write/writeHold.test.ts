// filid:contract AC-git-write-hold
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { testWriter } from '#tools/__tests__/helpers/testWriter';
import type { WriteOne } from '../../types/gitWriter';
import { hook } from './helpers/hook';

const DETACH = (id: string) => ({ form: 'switch-detach', id }) as const;

describe('a held repository', () => {
  let repository: TestRepository;
  let one: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a', '1');
    one = repository.commit('One');
  });
  afterEach(() => repository.dispose());
  const targetOf = ({ root }: TestRepository, commonDir = `${root}/.git`) => ({
    ...{ root, commonDir },
  });

  it('is refused at once to another write, also from another worktree or by another path', async () => {
    repository.run([
      'worktree',
      'add',
      '-q',
      repository.sibling('w'),
      '-b',
      'w',
    ]);
    fs.symlinkSync(repository.root, repository.sibling('link'), 'junction');
    const { writer } = testWriter();
    let release = () => {};
    const first = writer.hold(
      targetOf(repository),
      () => new Promise<void>((done) => (release = done)),
    );
    const common = `${repository.root}/.git`;
    const others = [
      targetOf(repository),
      targetOf(repository.adopt('w'), common),
      targetOf(repository, `${repository.sibling('link')}/.git`),
    ];
    let ran = 0;
    for (const target of others) {
      const held = await writer.hold(target, async () => (ran += 1));
      expect(held).toEqual({ held: false });
    }
    expect(ran).toBe(0);
    release();
    await first;
    const after = await writer.hold(targetOf(repository), async () => 'ran');
    expect(after).toEqual({ held: true, value: 'ran' });
  });

  it('is free again after a failure, and does not hold another repository', async () => {
    const other = TestRepository.create();
    const { writer } = testWriter();
    const failed = writer.hold(targetOf(repository), async () => {
      const inner = await writer.hold(targetOf(other), async () => 1);
      expect(inner.held).toBe(true);
      throw new Error('broken');
    });
    await expect(failed).rejects.toThrow('broken');
    expect((await writer.hold(targetOf(repository), async () => 1)).held).toBe(
      true,
    );
    other.dispose();
  });

  it('runs one call after the other, and none after its end', async () => {
    const { writer } = testWriter();
    let kept: WriteOne | undefined;
    await writer.hold(targetOf(repository), async (write) => {
      kept = write;
      const running = write(DETACH(one));
      await expect(write(DETACH(one))).rejects.toThrow(TypeError);
      expect(await running).toMatchObject({ exitCode: 0 });
      expect(await write(DETACH(one))).toMatchObject({ exitCode: 0 });
    });
    await expect(kept?.(DETACH(one))).rejects.toThrow(TypeError);
    // Also not while a later write holds it.
    await writer.hold(targetOf(repository), async () => {
      await expect(kept?.(DETACH(one))).rejects.toThrow(TypeError);
    });
  });

  it('may be written again after a call that was no form', async () => {
    const { write, writer } = testWriter();
    await expect(write(repository, DETACH('HEAD'))).rejects.toThrow(TypeError);
    await writer.hold(targetOf(repository), async (one_) => {
      await expect(one_(DETACH('HEAD'))).rejects.toThrow(TypeError);
      expect(await one_(DETACH(one))).toMatchObject({ exitCode: 0 });
    });
  });

  /** A merge whose hook says that it runs and waits a second. */
  const slowMerge = () => {
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('b', '1');
    const id = repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    const started = repository.sibling('started');
    hook(repository, 'pre-merge-commit', `touch '${started}'; sleep 1`);
    const fastForward = 'never';
    const merge = { form: 'merge', id, message: 'M', fastForward } as const;
    const hasStarted = () =>
      expect.poll(() => fs.existsSync(started)).toBe(true);
    return { merge, hasStarted };
  };

  it.each([
    ['failed', () => Promise.reject(new Error('broken'))],
    ['did not wait for its call', () => Promise.resolve()],
  ])('stays held while git runs, also when its body %s', async (_, end) => {
    const { merge, hasStarted } = slowMerge();
    const { writer } = testWriter();
    let kept: WriteOne | undefined;
    const first = writer.hold(targetOf(repository), async (write) => {
      kept = write;
      void write(merge);
      await hasStarted();
      return end();
    });
    const ended = first.then(
      () => undefined,
      () => undefined,
    );
    await hasStarted();
    // The body is over by now, and its merge is not.
    await new Promise((done) => setTimeout(done, 200));
    const second = await writer.hold(targetOf(repository), async () => 1);
    expect(second).toEqual({ held: false });
    await ended;
    expect(repository.text(['log', '-1', '--format=%s'])).toBe('M');
    await writer.hold(targetOf(repository), async () => {
      await expect(kept?.(DETACH(one))).rejects.toThrow(TypeError);
    });
  });

  it('is one also in other letters, where the system does not tell them apart', async () => {
    const root = repository.root.replace(/repo$/, 'REPO');
    const isSame = fs.existsSync(root);
    const { writer } = testWriter();
    await writer.hold(targetOf(repository), async () => {
      const common = isSame ? `${root}/.git` : `${repository.root}/.git`;
      const target = targetOf(repository, common);
      const other = await writer.hold(target, async () => 1);
      expect(other).toEqual({ held: false });
    });
  });

  it('gives how a write ended although the log fails on it', async () => {
    const onWriteEnd = () => {
      throw new Error('full disk');
    };
    const { write } = testWriter({}, { onWriteEnd });
    expect(await write(repository, DETACH(one))).toMatchObject({ exitCode: 0 });
  });

  it('is never written in a workspace that is not trusted, asked each time', async () => {
    let isTrusted = false;
    const { write } = testWriter({}, { isTrusted: () => isTrusted });
    const before = repository.text(['symbolic-ref', 'HEAD']);
    await expect(write(repository, DETACH(one))).rejects.toThrow(/trusted/);
    expect(repository.text(['symbolic-ref', 'HEAD'])).toBe(before);
    isTrusted = true;
    expect(await write(repository, DETACH(one))).toMatchObject({ exitCode: 0 });
  });
});
