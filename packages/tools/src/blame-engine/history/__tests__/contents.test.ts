// filid:contract AC-history-contents
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countingRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { createRevisionFileReader } from '../lib/contents/createRevisionFileReader';

describe('the contents of files that are asked for at once', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());

  /** Reads files of a commit at once, by the ids of their contents where one is given. */
  const setup = (of = repository, limit?: number) => {
    const { calls, runner } = countingRunner();
    const read = createRevisionFileReader(runner, limit);
    const ask = async (
      commit: string,
      files: Readonly<Record<string, string | undefined>>,
      mayFetch = false,
    ) => {
      const answers = await Promise.all(
        Object.entries(files).map(([name, content]) =>
          read(of.worktree(), commit, Buffer.from(name), { mayFetch, content }),
        ),
      );
      return answers.map((one) =>
        one.ok ? Buffer.from(one.value).toString('latin1') : one.error.kind,
      );
    };
    const forms = () => calls.map(([, , form]) => form);
    return { ask, forms };
  };
  const idsOf = (names: readonly string[], of = repository) =>
    Object.fromEntries(
      names.map((name) => [name, of.text(['rev-parse', `HEAD:${name}`])]),
    );

  it('come from two calls of git, however many there are', async () => {
    const names = Array.from({ length: 60 }, (_, at) => `f${at}.txt`);
    names.forEach((name) => repository.write(name, `text of ${name}\n`));
    repository.write('image.bin', Buffer.from([0, 255, 10, 13]));
    repository.write('empty', '');
    // Two files with one content.
    repository.write('same.txt', 'text of f0.txt\n');
    const commit = repository.commit('Seed');
    const files = idsOf([...names, 'image.bin', 'empty', 'same.txt']);
    const { ask, forms } = setup();
    expect(await ask(commit, files)).toEqual([
      ...names.map((name) => `text of ${name}\n`),
      ...['\0\xff\n\r', '', 'text of f0.txt\n'],
    ]);
    expect(forms()).toEqual(['--batch-check', '--batch']);
  });

  it('come from the next calls when they are asked for while git runs', async () => {
    const names = ['a', 'b', 'c', 'd'];
    names.forEach((name) => repository.write(name, name));
    const commit = repository.commit('Seed');
    const { a, b, c, d } = idsOf(names);
    const { ask, forms } = setup();
    const first = ask(commit, { a, b });
    await expect.poll(() => forms().length, { interval: 1 }).toBe(1);
    expect(await Promise.all([first, ask(commit, { c, d })])).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
    const both = ['--batch-check', '--batch'];
    expect(forms()).toEqual([...both, ...both]);
  });

  it('are read alone when there is one, or without its id', async () => {
    repository.write('a', 'one');
    repository.write('b', 'two');
    const commit = repository.commit('Seed');
    const { ask, forms } = setup();
    expect(await ask(commit, idsOf(['a']))).toEqual(['one']);
    expect(await ask(commit, { a: undefined, b: undefined })).toEqual([
      ...['one', 'two'],
    ]);
    expect(forms()).toEqual(['blob', 'blob', 'blob']);
  });

  it('are in calls of a limited size, and a larger one alone', async () => {
    const files = { a: 6, b: 4, c: 1, large: 11, d: 10 };
    Object.entries(files).forEach(([name, size]) =>
      repository.write(name, name[0]!.repeat(size)),
    );
    const commit = repository.commit('Seed');
    const { ask, forms } = setup(repository, 10);
    expect(await ask(commit, idsOf(Object.keys(files)))).toEqual([
      ...['a'.repeat(6), 'b'.repeat(4), 'c', 'l'.repeat(11), 'd'.repeat(10)],
    ]);
    expect(forms().toSorted()).toEqual([
      ...['--batch', '--batch', '--batch', '--batch-check', 'blob'],
    ]);
  });

  it('are read by their paths where an id names no content here, which tells why one fails', async () => {
    repository.write('a', 'one');
    repository.write('b', 'two');
    const commit = repository.commit('Seed');
    const { a } = idsOf(['a']);
    const { ask } = setup();
    const none = 'd'.repeat(40);
    // An address can be forged: the id of a commit is no content of a file.
    expect(await ask(commit, { a, b: none, gone: commit })).toEqual([
      ...['one', 'two', 'fatal'],
    ]);
  });

  it('are read alone when git fails for all of them', async () => {
    repository.write('a', 'one');
    repository.write('b', 'two');
    const commit = repository.commit('Seed');
    const { runner } = countingRunner();
    const read = createRevisionFileReader({
      ...runner,
      run: async (wt, args, options) => {
        if (args.includes('--batch-check')) {
          throw new Error('spawn');
        }
        return runner.run(wt, args, options);
      },
    });
    const files = Object.entries(idsOf(['a', 'b']));
    const read2 = () =>
      Promise.all(
        files.map(([name, content]) =>
          read(repository.worktree(), commit, Buffer.from(name), { content }),
        ),
      );
    expect((await read2()).every(({ ok }) => ok)).toBe(true);
    // The next ones are not kept waiting.
    expect((await read2()).every(({ ok }) => ok)).toBe(true);
  });

  it('are fetched only for those that may be, in a clone that lacks them', async () => {
    ['a', 'b', 'c'].forEach((name) => repository.write(name, `old ${name}`));
    const old = repository.commit('Old');
    const files = idsOf(['a', 'b', 'c']);
    ['a', 'b', 'c'].forEach((name) => repository.write(name, `new ${name}`));
    repository.commit('New');
    repository.run(['config', 'uploadpack.allowFilter', 'true']);
    repository.run(['config', 'uploadpack.allowAnySHA1InWant', 'true']);
    fs.rmSync(repository.sibling('clone'), { recursive: true, force: true });
    const words = ['--no-local', '--filter=blob:none'];
    const from = `file://${repository.root}`;
    repository.run([
      'clone',
      '-q',
      ...words,
      from,
      repository.sibling('clone'),
    ]);
    const clone = repository.adopt('clone');
    const missing = () =>
      clone
        .text(['rev-list', '--objects', '--all', '--missing=print'])
        .split('\n')
        .filter((line) => line.startsWith('?')).length;
    expect(missing()).toBe(3);
    const { ask } = setup(clone);
    expect(await ask(old, files)).toEqual(
      Array.from({ length: 3 }, () => 'data-not-fetched'),
    );
    expect(missing()).toBe(3);
    const { a, b } = files;
    expect(await ask(old, { a, b }, true)).toEqual(['old a', 'old b']);
    expect(missing()).toBe(1);
  });
});
