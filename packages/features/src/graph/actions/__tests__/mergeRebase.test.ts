// filid:contract AC-graph-actions-merge-rebase
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('two histories', () => {
  let repository: TestRepository;
  let main: string;
  let side: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('b.txt', '1');
    side = repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    repository.write('c.txt', '1');
    main = repository.commit('Two');
    repository.write('new.txt', 'mine');
  });
  afterEach(() => repository.dispose());
  const title = () => repository.text(['log', '-1', '--format=%B']);

  it.each([
    ['refs/heads/side', 'side'],
    ['refs/remotes/o/far', 'o/far'],
    ['refs/tags/v1', 'v1'],
  ])('are merged from %s with the title git gives', async (ref, typed) => {
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', ref, side]);
    repository.run(['config', 'merge.log', 'true']);
    repository.run(['merge', '-q', '--no-edit', typed]);
    const wanted = title();
    repository.run(['reset', '-q', '--hard', main]);
    const { run } = actionsFixture(repository);
    const answer = await run('merge', { ref });
    expect(answer).toEqual({
      ...{ kind: 'done', done: { before: main, after: repository.head() } },
    });
    expect(title()).toBe(wanted);
    expect(repository.text(['rev-parse', 'HEAD^2'])).toBe(side);
    expect(repositoryState(repository).files).toMatchObject({
      ...{ 'b.txt': '1', 'c.txt': '1', 'new.txt': 'mine' },
    });
  });

  it('are joined without a commit where that is possible, unless wanted', async () => {
    repository.run(['checkout', '-q', '-b', 'old', 'main~1']);
    const { run, preview } = actionsFixture(repository);
    const ref = 'refs/heads/side';
    expect((await preview('merge', { ref })).facts).toMatchObject({
      ...{ ahead: 0, behind: 1, commit: side },
    });
    await run('merge', { ref });
    expect(repository.head()).toBe(side);
    repository.run(['reset', '-q', '--hard', 'side~1']);
    await run('merge', { ref }, { alwaysMakesCommit: true });
    expect(repository.text(['rev-parse', 'HEAD^2'])).toBe(side);
  });

  it('stop at a conflict, with the files, and go back', async () => {
    repository.write('b.txt', 'ours');
    const quoted = oddName('한글 "x".txt');
    repository.write(quoted, 'ours');
    repository.run(['rm', '-q', '--cached', 'new.txt'], { allowFail: true });
    fs.rmSync(`${repository.root}/new.txt`);
    const ours = repository.commit('Ours');
    repository.run(['checkout', '-q', 'side']);
    repository.write(quoted, 'theirs');
    repository.commit('Theirs');
    repository.run(['checkout', '-q', 'main']);
    repository.write('new.txt', 'mine');
    const before = repositoryState(repository);
    for (const name of ['merge', 'rebase'] as const) {
      const { run } = actionsFixture(repository);
      const answer = await run(name, { ref: 'refs/heads/side' });
      expect(answer).toMatchObject({
        ...{ kind: 'stopped', at: name },
        files: ['b.txt', quoted],
      });
      expect((await run('abort', {})).kind).toBe('done');
      expect(repositoryState(repository)).toEqual(before);
    }
    expect(repository.head()).toBe(ours);
  });

  it('go back although a file was written again with the same contents', async () => {
    repository.write('b.txt', 'ours');
    repository.commit('Ours');
    repository.run(['merge', 'side'], { allowFail: true });
    fs.utimesSync(`${repository.root}/a.txt`, 1, 1);
    const { run } = actionsFixture(repository);
    expect(await run('abort', {})).toMatchObject({ kind: 'done' });
  });

  it('stop with what git says of the conflict, which it does not call an error', async () => {
    repository.write('b.txt', 'ours');
    repository.commit('Ours');
    const { run } = actionsFixture(repository);
    expect(await run('merge', { ref: 'refs/heads/side' })).toMatchObject({
      ...{ kind: 'stopped', at: 'merge', files: ['b.txt'] },
      text: expect.stringMatching(/^CONFLICT \(.*b\.txt/m),
    });
  });

  it('name what git had put away for a merge that is aborted', async () => {
    repository.run(['config', 'merge.autoStash', 'true']);
    repository.write('b.txt', 'ours');
    repository.commit('Ours');
    repository.write('a.txt', 'mine');
    const { run, preview } = actionsFixture(repository);
    const answer = await run('merge', { ref: 'refs/heads/side' });
    expect(answer).toMatchObject({ kind: 'stopped', at: 'merge' });
    const putAway = repository.text(['rev-parse', 'MERGE_AUTOSTASH']);
    expect((await preview('abort', {})).facts.putAway).toBe(putAway);
    expect(await run('abort', {})).toMatchObject({ kind: 'done' });
    expect(repositoryState(repository).files).toMatchObject({
      'a.txt': 'mine',
    });
  });

  it('are left half joined by a hook that fails, which is no conflict', async () => {
    const hook = `${repository.root}/.git/hooks/pre-merge-commit`;
    fs.mkdirSync(`${repository.root}/.git/hooks`, { recursive: true });
    fs.writeFileSync(hook, '#!/bin/sh\necho not today >&2; exit 1\n', {
      ...{ mode: 0o755 },
    });
    const { run } = actionsFixture(repository);
    expect(await run('merge', { ref: 'refs/heads/side' })).toMatchObject({
      ...{ kind: 'stopped', at: 'merge', files: [], finished: ['prepare'] },
      text: expect.stringContaining('not today'),
    });
    expect((await run('abort', {})).kind).toBe('done');
    expect(repository.head()).toBe(main);
  });

  it('are put in one line by a rebase, which tells who else has the commits', async () => {
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/o/main', main]);
    repository.write('d.txt', '1');
    fs.rmSync(`${repository.root}/new.txt`);
    const three = repository.commit('Three');
    const { run, preview } = actionsFixture(repository);
    const input = { ref: 'refs/heads/side' };
    expect((await preview('rebase', input)).facts).toMatchObject({
      ...{ ahead: 2, behind: 1, merges: 0, pushed: [main] },
    });
    const answer = await run('rebase', input);
    const done = { before: three, after: repository.head() };
    expect(answer).toEqual({ kind: 'done', done });
    const log = ['log', '--format=%s'];
    expect(repository.text(log)).toBe('Three\nTwo\nSide\nOne');
  });

  it('move other branches along when the user wants that, which the answer names', async () => {
    fs.rmSync(`${repository.root}/new.txt`);
    repository.write('d.txt', '1');
    repository.commit('Three');
    repository.run(['branch', 'part', main]);
    repository.run([
      'worktree',
      'add',
      '-q',
      repository.sibling('w'),
      '-b',
      'held',
      main,
    ]);
    const { run } = actionsFixture(repository);
    const input = { ref: 'refs/heads/side' };
    const part = 'refs/heads/part';
    repository.run(['config', 'rebase.updateRefs', 'true']);
    const answer = await run('rebase', input);
    const after = repository.text(['rev-parse', 'part']);
    expect(answer).toMatchObject({
      ...{ kind: 'done' },
      done: { others: [{ ref: part, before: main, after }] },
    });
    expect(after).toBe(repository.text(['rev-parse', 'main~1']));
    expect(repository.text(['rev-parse', 'held'])).toBe(main);
  });

  it('are left without a commit by a setting, which is told', async () => {
    const setting = 'branch.main.mergeOptions';
    repository.run(['config', setting, '--squash']);
    const { run } = actionsFixture(repository);
    expect(await run('merge', { ref: 'refs/heads/side' })).toEqual({
      ...{ kind: 'done', done: { before: main, after: main } },
    });
  });

  it('are refused where there is nothing to join, or nothing yet', async () => {
    const { refusal, preview } = actionsFixture(repository);
    repository.run(['tag', 'old', 'main~1']);
    for (const name of ['merge', 'rebase'] as const) {
      const of = (ref: string) => refusal(name, { ref });
      expect(await of('refs/tags/old')).toBe('nothing-to-do');
      expect(await of('side')).toBe('not-found');
    }
    repository.run(['merge', '-q', '--no-edit', 'side']);
    repository.run(['checkout', '-q', 'side']);
    repository.write('e.txt', '1');
    repository.commit('Later');
    repository.run(['checkout', '-q', 'main']);
    const again = await preview('rebase', { ref: 'refs/heads/side' });
    expect(again.facts.merges).toBe(1);
    repository.run(['checkout', '-q', '--orphan', 'empty']);
    const first = refusal('merge', { ref: 'refs/heads/side' });
    expect(await first).toBe('unborn-head');
  });
});
