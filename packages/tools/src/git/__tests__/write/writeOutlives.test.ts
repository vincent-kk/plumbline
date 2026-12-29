// filid:contract AC-git-write-outlives
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { temporaryEnvironment } from '#tools/__tests__/helpers/temporaryEnvironment';
import { bundleWorker } from '#tools/__tests__/helpers/forkBundledWorker';
import { needs } from '#tools/__tests__/helpers/needs';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { testWriter } from '#tools/__tests__/helpers/testWriter';
import type { WriteCall } from '../../types/writeCall';
import { hook, program } from './helpers/hook';

const NAMES = ['one', 'two', 'three', 'four'];

describe('a write', () => {
  let bundle: Awaited<ReturnType<typeof bundleWorker>>;
  let repository: TestRepository;
  let main: string;
  let base: string;
  beforeAll(async () => {
    bundle = await bundleWorker(
      path.join(import.meta.dirname, 'helpers/writeWorker.ts'),
    );
  });
  afterAll(() => bundle.dispose());
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a', '1');
    base = repository.commit('Base');
    repository.run(['checkout', '-q', '-b', 'side']);
    for (const name of NAMES) {
      repository.write(name, name);
      repository.commit(name);
    }
    repository.run(['checkout', '-q', 'main']);
    repository.write('three', 'ours');
    main = repository.commit('Clash');
    repository.run(['checkout', '-q', 'side']);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    repository.dispose();
  });
  const titles = () => repository.text(['log', '--format=%s']).split('\n');
  const git = (name: string) => path.join(repository.root, '.git', name);
  /**
   * Begins a call in another process, kills that while git is at work, and waits for the end of git itself. The hook
   * holds git until the process is gone, and speaks at every change of a reference before and after.
   * @param isOver - Tells by the repository that git has come to its end. The number that a hook has for git is none of
   *   Windows.
   */
  const outlive = async (call: WriteCall, isOver: () => boolean) => {
    const [gone, spoken] = ['gone', 'spoken'].map((one) =>
      repository.sibling(one),
    );
    const script = `echo "hook speaks" >&2; echo spoken >> '${spoken}'
while [ -e '${spoken}' ] && [ ! -e '${gone}' ]; do sleep 0.05; done`;
    hook(repository, 'reference-transaction', script);
    const worker = bundle.fork([repository.root, JSON.stringify(call)]);
    const heard = () =>
      fs.existsSync(spoken!)
        ? fs.readFileSync(spoken!, 'utf8').split('\n')
        : [];
    await expect.poll(() => heard().length).toBeGreaterThan(1);
    worker.kill();
    await worker.exited;
    fs.writeFileSync(gone!, '');
    await expect.poll(isOver).toBe(true);
    // It has spoken again with nobody there.
    expect(heard().length).toBeGreaterThan(2);
  };

  it.each(['as it is', 'with the true git first'])(
    'goes on to its end when the process that began it is gone, by a search path %s',
    async (searchPath) => {
      if (searchPath !== 'as it is') {
        // As in a window that was opened from the shell of Git for Windows.
        const folder = path.resolve(
          repository.text(['--exec-path']),
          '../../bin',
        );
        const isSearchPath = (one: string) => one.toUpperCase() === 'PATH';
        const name = Object.keys(process.env).find(isSearchPath) ?? 'PATH';
        vi.stubEnv(name, [folder, process.env[name]].join(path.delimiter));
      }
      const onto = base;
      repository.run(['checkout', '-q', '-B', 'other', base]);
      repository.write('b', '1');
      const other = repository.commit('Other');
      repository.run(['checkout', '-q', 'side']);
      const side = repository.head();
      // It takes its folder away last.
      await outlive(
        { form: 'rebase', onto: other, after: onto },
        () =>
          !fs.existsSync(git('rebase-merge')) &&
          repository.text(['branch', '--show-current']) === 'side' &&
          repository.head() !== side,
      );
      expect(titles()).toEqual([...NAMES.toReversed(), 'Other', 'Base']);
      expect(repository.text(['branch', '--show-current'])).toBe('side');
    },
  );

  it('stops at a conflict then too, and goes on with every commit', async () => {
    // It names the commit that it stopped at when all else is written.
    await outlive(
      { form: 'rebase', onto: main, after: base },
      () =>
        fs.existsSync(git('REBASE_HEAD')) && !fs.existsSync(git('index.lock')),
    );
    expect(repository.text(['log', '-1', '--format=%s', 'REBASE_HEAD'])).toBe(
      'three',
    );
    repository.write('three', 'both');
    repository.run(['add', 'three']);
    repository.run(['-c', 'core.editor=true', 'rebase', '--continue']);
    expect(titles()).toEqual([...NAMES.toReversed(), 'Clash', 'Base']);
  });

  it('writes into a file only when it is no talk with a remote', async () => {
    // The shell of Git for Windows looks for a file by its name, which this one has lost.
    const node = process.execPath.replaceAll('\\', '/');
    const told = `'${node}' -e 'console.error(require("node:fs").fstatSync(2).isFile() ? "file" : "pipe")'`;
    hook(repository, 'post-checkout', told);
    const { write } = testWriter();
    const local = await write(repository, { form: 'switch', name: 'main' });
    expect(local).toMatchObject({ text: expect.stringContaining('file\n') });
    const ssh = program(repository, 'ssh', `${told}; exit 1`);
    repository.run(['config', 'core.sshCommand', ssh]);
    repository.run(['remote', 'add', 'o', 'ssh://host.invalid/r']);
    const remote = await write(repository, { form: 'fetch', remote: 'o' });
    expect(remote).toMatchObject({ text: expect.stringContaining('pipe\n') });
  });

  it('is done with pipes when no file can be made', async () => {
    Object.entries(temporaryEnvironment(repository.sibling('missing'))).forEach(
      ([name, value]) => vi.stubEnv(name, value),
    );
    hook(repository, 'post-checkout', 'echo why >&2; exit 1');
    const call = { form: 'switch', name: 'main' } as const;
    const end = await testWriter().write(repository, call);
    expect(end).toMatchObject({
      exitCode: 1,
      text: expect.stringMatching(/why/),
    });
  });

  needs('openFileList').it(
    'leaves no file open, also after a program that a hook left behind',
    async () => {
      const open = () => fs.readdirSync('/dev/fd').length;
      const { write } = testWriter();
      await write(repository, { form: 'switch', name: 'main' });
      const before = open();
      hook(repository, 'post-checkout', 'sleep 1.5 &');
      await write(repository, { form: 'switch', name: 'side' });
      expect(open()).toBe(before + 2);
      await expect.poll(open).toBe(before);
    },
  );

  it('keeps the reason after more than a file may hold', async () => {
    hook(
      ...([repository, 'post-checkout'] as const),
      `yes 'a line of a hook' 2>/dev/null | head -n 2400000 >&2; sleep 0.4; echo REASON >&2; exit 1`,
    );
    const call = { form: 'switch', name: 'main' } as const;
    const end = await testWriter().write(repository, call);
    const text = 'text' in end ? end.text : '';
    expect(text).toMatch(/a line of a hook\nREASON\n$/);
    expect(text.length).toBeLessThanOrEqual(64 * 1024);
  });
});
