// filid:contract AC-git-forced-hook
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@tests/helpers/testRepository';
import { testWriter } from '@tests/helpers/testWriter';
import type { WriteCall } from '../../types/writeCall';
import { hook } from './helpers/hook';

/** A path as the shell of a hook reads it, which on Windows is that of git. */
const inShell = (file: string) => `'${file.replaceAll('\\', '/')}'`;

describe('a stop by force while a hook never ends', () => {
  let repository: TestRepository;
  let merge: WriteCall;
  let started: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a', '1');
    repository.commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('b', '1');
    const id = repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('c', '1');
    repository.commit('Two');
    merge = { form: 'merge', id, message: 'Merged' };
    started = repository.sibling('started');
  });
  afterEach(() => repository.dispose());

  /** Forces the merge to end once its hook runs, in a hold of the repository. */
  const force = async () => {
    const { writer } = testWriter();
    const target = repository.worktree();
    const stop = new AbortController();
    const held = writer.hold(target, (write) =>
      write(merge, { force: stop.signal }),
    );
    await expect
      .poll(() => fs.existsSync(started) && fs.statSync(started).size > 0)
      .toBe(true);
    stop.abort();
    expect(await writer.hold(target, async () => 1)).toEqual({ held: false });
    expect(await held).toMatchObject({ value: { kind: 'forced' } });
    expect(await writer.hold(target, async () => 1)).toMatchObject({
      value: 1,
    });
  };

  it('leaves no lock and no commit, and the repository is free only afterwards', async () => {
    const before = repository.head();
    hook(
      repository,
      'pre-merge-commit',
      `echo 1 > ${inShell(started)}; sleep 60`,
    );
    await force();
    const locks = fs
      .readdirSync(path.join(repository.root, '.git'), {
        ...{ recursive: true, encoding: 'utf8' },
      })
      .filter((name) => name.endsWith('.lock'));
    expect(locks).toEqual([]);
    expect(repository.head()).toBe(before);
  });

  it('starts nothing when it came before the start', async () => {
    const { write } = testWriter({}, { gitPath: repository.sibling('none') });
    const force = AbortSignal.abort();
    expect(await write(repository, merge, { force })).toEqual({
      ...{ kind: 'forced', text: '' },
    });
    const fetch = { form: 'fetch', remote: 'o' } as const;
    expect(await write(repository, fetch, { cancel: force })).toEqual({
      ...{ kind: 'cancelled', text: '' },
    });
  });

  it('ends a program that the hook runs', async () => {
    const script = repository.sibling('waits.cjs');
    const text = `require('node:fs').writeFileSync(${JSON.stringify(started)}, String(process.pid)); setInterval(() => {}, 1000);`;
    fs.writeFileSync(script, text);
    const run = [process.execPath, script].map(inShell).join(' ');
    hook(repository, 'pre-merge-commit', run);
    await force();
    const pid = Number(fs.readFileSync(started, 'utf8'));
    const isAlive = () => {
      try {
        return process.kill(pid, 0);
      } catch {
        return false;
      }
    };
    await expect.poll(isAlive).toBe(false);
  });
});
