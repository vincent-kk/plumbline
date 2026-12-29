// filid:contract AC-repo-locate
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createGitRunner, type GitRunner } from '#core/tools/git';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import { installProgram } from '#core/__tests__/helpers/installProgram';
import { isolatedEnvironment } from '#core/__tests__/helpers/isolatedEnvironment';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import { createRepoLocator } from '../lib/locate/createRepoLocator';

const realRunner = testRunner;
const counting = countingRunner;

const text = (bytes: Uint8Array | undefined) =>
  bytes === undefined ? undefined : Buffer.from(bytes).toString();

describe('createRepoLocator on real git', () => {
  let repository: TestRepository;
  afterEach(() => repository?.dispose());

  const seeded = () => {
    repository = TestRepository.create();
    repository.write('a.txt', 'a\n');
    repository.write('src/deep/x.ts', 'x\n');
    repository.commit('seed');
    return repository;
  };

  it('finds the top level, git folder and path of a file in a subfolder', async () => {
    const repo = seeded();
    const located = await createRepoLocator(realRunner()).locate(
      path.join(repo.root, 'src/deep/x.ts'),
    );
    expect(located.ok && located.value).toMatchObject({
      worktree: {
        root: repo.root,
        gitDir: path.posix.join(repo.root, '.git'),
        commonDir: path.posix.join(repo.root, '.git'),
        partialClone: false,
      },
    });
    expect(located.ok && text(located.value?.path)).toBe('src/deep/x.ts');
  });

  it('gives a linked worktree its own git folder and the main common folder', async () => {
    const repo = seeded();
    repo.run(['worktree', 'add', '-q', repo.sibling('linked')]);
    const located = await createRepoLocator(realRunner()).locate(
      path.join(repo.sibling('linked'), 'a.txt'),
    );
    expect(located.ok && located.value?.worktree).toMatchObject({
      root: repo.sibling('linked'),
      gitDir: path.posix.join(repo.root, '.git/worktrees/linked'),
      commonDir: path.posix.join(repo.root, '.git'),
    });
  });

  it('gives a nested repository and a submodule their own worktrees', async () => {
    const repo = seeded();
    const inner = repo.adopt('repo/inner');
    fs.mkdirSync(inner.root);
    inner.run(['init', '-q', '-b', 'main']);
    inner.write('i.txt', 'i\n');
    inner.commit('inner');
    const source = repo.adopt('source');
    fs.mkdirSync(source.root);
    source.run(['init', '-q', '-b', 'main']);
    source.write('s.txt', 's\n');
    source.commit('source');
    repo.run([
      '-c',
      'protocol.file.allow=always',
      'submodule',
      'add',
      '-q',
      source.root,
      'sub',
    ]);
    repo.commit('add submodule');
    const locator = createRepoLocator(realRunner());
    const nested = await locator.locate(path.join(inner.root, 'i.txt'));
    expect(nested.ok && nested.value?.worktree.root).toBe(inner.root);
    expect(nested.ok && nested.value?.worktree.gitDir).toBe(
      path.posix.join(inner.root, '.git'),
    );
    const sub = await locator.locate(path.join(repo.root, 'sub/s.txt'));
    expect(sub.ok && sub.value?.worktree).toMatchObject({
      root: path.posix.join(repo.root, 'sub'),
      gitDir: path.posix.join(repo.root, '.git/modules/sub'),
    });
    expect(sub.ok && text(sub.value?.path)).toBe('s.txt');
  });

  it('finds a repository inside an opened parent folder and nothing beside it', async () => {
    const repo = seeded();
    const parent = path.dirname(repo.root);
    fs.writeFileSync(path.join(parent, 'loose.txt'), 'loose\n');
    const locator = createRepoLocator(realRunner());
    const inside = await locator.locate(path.join(repo.root, 'a.txt'));
    expect(inside.ok && inside.value?.worktree.root).toBe(repo.root);
    expect(await locator.locate(path.join(parent, 'loose.txt'))).toEqual({
      ok: true,
      value: undefined,
    });
  });

  it('asks git once per folder, also for requests that overlap', async () => {
    const repo = seeded();
    repo.write('src/deep/y.ts', 'y\n');
    const { runner, calls } = counting(realRunner());
    const locator = createRepoLocator(runner);
    const [x, y] = await Promise.all([
      locator.locate(path.join(repo.root, 'src/deep/x.ts')),
      locator.locate(path.join(repo.root, 'src/deep/y.ts')),
    ]);
    expect(x.ok && text(x.value?.path)).toBe('src/deep/x.ts');
    expect(y.ok && text(y.value?.path)).toBe('src/deep/y.ts');
    await locator.locate(path.join(repo.root, 'a.txt'));
    expect(calls.filter((call) => call[1] === 'rev-parse')).toHaveLength(2);
  });

  it('asks again for a folder that was not a repository', async () => {
    repository = TestRepository.create();
    const plain = repository.sibling('plain');
    fs.mkdirSync(plain);
    fs.writeFileSync(path.join(plain, 'p.txt'), 'p\n');
    const locator = createRepoLocator(realRunner());
    expect(await locator.locate(path.join(plain, 'p.txt'))).toEqual({
      ok: true,
      value: undefined,
    });
    repository.run(['init', '-q', '-b', 'main'], { cwd: plain });
    const after = await locator.locate(path.join(plain, 'p.txt'));
    expect(after.ok && after.value?.worktree.root).toBe(plain);
  });

  it('is no answer that there is none when git cannot read the one that is there', async () => {
    const repo = seeded();
    const file = path.join(repo.root, 'a.txt');
    const config = path.join(repo.root, '.git/config');
    const good = fs.readFileSync(config);
    fs.writeFileSync(config, 'no setting\n');
    const locator = createRepoLocator(realRunner());
    expect(await locator.locate(file)).toMatchObject({
      ...{ ok: false, error: { kind: 'fatal' } },
    });
    fs.writeFileSync(config, good);
    const found = await locator.locate(file);
    expect(found.ok && found.value?.worktree.root).toBe(repo.root);
    // The folder of git itself is no place of a file that anybody works on.
    const inside = await locator.locate(config);
    expect(inside).toEqual({ ok: true, value: undefined });
  });

  it('answers for one repository while git hangs in another, and ends that when nobody waits', async () => {
    const repo = seeded();
    const hung = repo.sibling('hung');
    const folders = ['a', 'b', 'c', 'd', 'e'].map((name) => `${hung}/${name}`);
    folders.forEach((folder) => fs.mkdirSync(folder, { recursive: true }));
    fs.mkdirSync(repo.sibling('plain'));
    /** Installs a git that hangs where the expression is true, and else is the real one. */
    const gitHangingAt = (where: string) =>
      installProgram(
        repo.sibling('git-that-hangs'),
        `if (${where}) {
          setTimeout(() => undefined, 60_000);
        } else {
          const run = require('node:child_process').spawnSync;
          process.exitCode = run('git', args, { stdio: 'inherit' }).status;
        }`,
      );
    const gitPath = gitHangingAt(
      `process.cwd().startsWith(${JSON.stringify(path.normalize(hung))})`,
    );
    const environment = isolatedEnvironment();
    // Those that hang here end because nobody waits for them any more, and not by the limit.
    const locator = createRepoLocator(
      createGitRunner({ ...{ environment, gitPath }, processorCount: 4 }),
      600_000,
    );
    await locator.locate(path.join(repo.root, 'a.txt'));
    const closed = new AbortController();
    const waiting = folders.map((folder) =>
      locator.locate(`${folder}/x.txt`, closed.signal),
    );
    const again = locator.locate(`${folders[0]}/y.txt`, closed.signal);
    const deep = path.join(repo.root, 'src/deep/x.ts');
    const found = await locator.locate(deep);
    expect(found.ok && found.value?.worktree.root).toBe(repo.root);
    closed.abort();
    const cancelled = { ok: false, error: { kind: 'cancelled' } };
    expect(await Promise.all([...waiting, again])).toEqual(
      Array(6).fill(cancelled),
    );
    // Those had all that folders of unknown repositories can have.
    const plain = repo.sibling('plain/p.txt');
    const none = { ok: true, value: undefined };
    expect(await locator.locate(plain)).toEqual(none);
    // Nobody gives up here, so only the limit makes room. The calls that hang alone have it: how long a git takes that answers is up
    // to the machine.
    const inner = createGitRunner({
      ...{ environment, gitPath },
      processorCount: 4,
    });
    const impatient = createRepoLocator(
      {
        ...inner,
        run: (at, args, { limitMs = 0, ...options } = {}) => {
          const hangs =
            at.root.startsWith(hung) || args.includes('--get-regexp');
          return inner.run(at, args, {
            ...options,
            ...(hangs && { limitMs }),
          });
        },
      },
      500,
    );
    const stuck = folders.map((folder) => impatient.locate(`${folder}/x.txt`));
    expect(await impatient.locate(plain)).toEqual(none);
    // The second question about a folder can hang as well.
    gitHangingAt(`args.includes('--get-regexp')`);
    stuck.push(impatient.locate(path.join(repo.root, 'a.txt')));
    (await Promise.all(stuck)).forEach((ended) =>
      expect(ended).toMatchObject({ ok: false, error: { kind: 'killed' } }),
    );
  });

  it('counts a new folder of a known worktree for its whole repository', async () => {
    const repo = seeded();
    const linked = repo.sibling('linked');
    repo.run(['worktree', 'add', '-q', linked]);
    const inner = realRunner();
    const shares: (string | undefined)[] = [];
    const locator = createRepoLocator({
      ...inner,
      run: (at, args, options) => {
        shares.push(options?.share ?? at.commonDir);
        return inner.run(at, args, options);
      },
    });
    await locator.locate(path.join(linked, 'a.txt'));
    await locator.locate(path.join(linked, 'src/deep/x.ts'));
    const common = path.posix.join(repo.root, '.git');
    expect(shares).toEqual(['unknown', common, common]);
  });

  it('asks anew for whoever comes after all others gave up', async () => {
    const repo = seeded();
    const { runner } = counting(realRunner());
    const locator = createRepoLocator(runner);
    const file = path.join(repo.root, 'a.txt');
    const closed = new AbortController();
    const first = locator.locate(file, closed.signal);
    closed.abort();
    expect((await first).ok).toBe(false);
    const second = await locator.locate(file);
    expect(second.ok && second.value?.worktree.root).toBe(repo.root);
    expect((await locator.locate(file)).ok).toBe(true);
    // Also for one who asks in the very moment in which the last one leaves.
    for (let turns = 0; turns < 10; turns++) {
      locator.forget();
      const late = new AbortController();
      const given = locator.locate(file, late.signal);
      late.abort();
      for (let turn = 0; turn < turns; turn++) {
        await Promise.resolve();
      }
      const asked = locator.locate(file);
      expect((await given).ok).toBe(false);
      expect((await asked).ok, `after ${turns} turns`).toBe(true);
    }
  });

  it('forgets one worktree or everything when told to', async () => {
    const repo = seeded();
    const { runner, calls } = counting(realRunner());
    const locator = createRepoLocator(runner);
    const file = path.join(repo.root, 'a.txt');
    const found: string[] = [];
    const listening = locator.onKnown(({ root }) => found.push(root));
    await locator.locate(file);
    expect(found).toEqual([repo.root]);
    listening.dispose();
    const gitDir = path.posix.join(repo.root, '.git');
    locator.forget(gitDir);
    await locator.locate(file);
    expect(locator.known(gitDir)?.root).toBe(repo.root);
    locator.forget();
    expect(locator.known(gitDir)?.root).toBe(repo.root);
    locator.forget(gitDir);
    expect(locator.known(gitDir)).toBeUndefined();
    await locator.locate(file);
    expect(calls.filter((call) => call[1] === 'rev-parse')).toHaveLength(3);
    expect(found).toHaveLength(1);
  });

  it('runs git in the file folder when the process working folder is /', async () => {
    const repo = seeded();
    const { runner, calls } = counting(realRunner());
    const previous = process.cwd();
    process.chdir('/');
    try {
      const located = await createRepoLocator(runner).locate(
        path.join(repo.root, 'src/deep/x.ts'),
      );
      expect(located.ok && located.value?.worktree.root).toBe(repo.root);
    } finally {
      process.chdir(previous);
    }
    expect(calls.every((call) => call[0] !== '/')).toBe(true);
  });

  it('detects a partial clone and tells an ordinary clone apart', async () => {
    const repo = seeded();
    repo.run(['config', 'uploadpack.allowFilter', 'true']);
    repo.run(
      [
        'clone',
        '-q',
        '--filter=blob:none',
        '--no-local',
        `file://${repo.root}`,
        repo.sibling('partial'),
      ],
      { cwd: path.dirname(repo.root) },
    );
    repo.run(
      [
        'clone',
        '-q',
        '--no-local',
        `file://${repo.root}`,
        repo.sibling('full'),
      ],
      { cwd: path.dirname(repo.root) },
    );
    const locator = createRepoLocator(realRunner());
    const partial = await locator.locate(
      path.join(repo.sibling('partial'), 'a.txt'),
    );
    const full = await locator.locate(path.join(repo.sibling('full'), 'a.txt'));
    expect(partial.ok && partial.value?.worktree.partialClone).toBe(true);
    expect(full).toMatchObject({
      ok: true,
      value: { worktree: { partialClone: false } },
    });
  });
});

/** A runner whose `run` answers from `answer`; the other calls are never used here. */
const fakeRunner = (answer: GitRunner['run']): GitRunner => ({
  version: async () => ({ ok: true, value: '2.56.1' }),
  run: answer,
  runPathFiltered: async () => ({ ok: false, error: { kind: 'cancelled' } }),
  stream: () => ({
    [Symbol.asyncIterator]: () => ({
      next: async () => ({ done: true, value: undefined }),
    }),
  }),
});

describe('createRepoLocator failures', () => {
  const folder = '/nowhere/repo';

  it('returns a failure such as dubious ownership and asks again next time', async () => {
    let calls = 0;
    const locator = createRepoLocator(
      fakeRunner(async () => {
        calls += 1;
        return { ok: false, error: { kind: 'dubious-ownership' } };
      }),
    );
    expect(await locator.locate(`${folder}/f.txt`)).toEqual({
      ok: false,
      error: { kind: 'dubious-ownership' },
    });
    await locator.locate(`${folder}/f.txt`);
    expect(calls).toBe(2);
  });

  it('asks again whether the repository is a partial clone after that check failed', async () => {
    let configCalls = 0;
    const locator = createRepoLocator(
      fakeRunner(async (_wt, args) => {
        if (args[0] === 'rev-parse') {
          return {
            ok: true,
            value: Buffer.from(`${folder}\n${folder}/.git\n${folder}/.git\n\n`),
          };
        }
        configCalls += 1;
        return configCalls === 1
          ? { ok: false, error: { kind: 'spawn-failed', code: 'EMFILE' } }
          : { ok: false, error: { kind: 'exit', code: 1, stderr: '' } };
      }),
    );
    expect(await locator.locate(`${folder}/f.txt`)).toEqual({
      ok: false,
      error: { kind: 'spawn-failed', code: 'EMFILE' },
    });
    const second = await locator.locate(`${folder}/f.txt`);
    expect(second).toMatchObject({
      ok: true,
      value: { worktree: { partialClone: false } },
    });
  });
});
