// filid:contract AC-graph-actions-rewrite
import type { GraphHead } from '#features/graph/data';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hasAbility } from '@plumbline/tools/src/__tests__/helpers/abilities';
import { needs } from '@plumbline/tools/src/__tests__/helpers/needs';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readHooks } from '../lib/facts/readHooks';
import { actionsFixture } from './helpers/actionsFixture';
import { planOf } from './helpers/planOf';

describe('the last commits of a branch', () => {
  let repository: TestRepository;
  let ids: string[];
  const make = (options: { refFormat?: 'reftable' } = {}) => {
    repository = TestRepository.create(options);
    ids = ['0', '1', '2', '3', '4'].map((text) => {
      repository.write(`${text}.txt`, text);
      return repository.commit(`Commit ${text}`);
    });
  };
  beforeEach(() => make());
  afterEach(() => repository.dispose());
  const at = (index: number) => ids[index] ?? '';
  const subjects = () =>
    repository.text(['log', '--reverse', '--format=%s']).split('\n');

  it.each([{}, { refFormat: 'reftable' }] as const)(
    'are joined and reordered, and nothing else changes, in %j',
    async (options) => {
      repository.dispose();
      make(options);
      repository.write('1.txt', 'edited');
      repository.write('2.txt', 'staged');
      repository.run(['add', '2.txt']);
      repository.write('new.txt', 'mine');
      const before = repositoryState(repository);
      const { run } = actionsFixture(repository);
      const plan = planOf([at(1)], [at(4)], [at(2), at(3)]);
      const answer = await run('rewrite', { plan });
      const after = repository.head();
      expect(answer).toEqual({
        ...{ kind: 'done', done: { before: at(4), after, dropped: [] } },
      });
      expect(subjects()).toEqual([
        ...['Commit 0', 'Commit 1', 'Commit 4', 'Commit 2'],
      ]);
      expect(repository.text(['log', '-1', '--format=%B'])).toBe(
        'Commit 2\n\nCommit 3',
      );
      // What did not change its place is the same commit.
      expect(repository.text(['rev-parse', 'HEAD~2'])).toBe(at(1));
      const { refs, commit, ...rest } = repositoryState(repository);
      expect(rest).toEqual({
        ...{ ...before, refs: undefined, commit: undefined },
      });
      expect([refs, commit]).toEqual([[`refs/heads/main ${after}`], after]);
      const logs = ['main', 'HEAD'].map((ref) =>
        repository.text(['reflog', '-1', '--format=%gs', ref]),
      );
      expect(logs).toEqual(Array(2).fill('rewrite: join or reorder commits'));
    },
  );

  it('may begin with the first of all', async () => {
    const { run } = actionsFixture(repository);
    const [zero = '', ...others] = ids;
    await run('rewrite', {
      plan: planOf([others[0] ?? ''], [zero], others.slice(1)),
    });
    expect(subjects()).toEqual(['Commit 1', 'Commit 0', 'Commit 2']);
    const roots = ['rev-list', '--max-parents=0', '--count', 'HEAD'];
    expect(repository.text(roots)).toBe('1');
  });

  needs('fileModes').it(
    'are told with all that a confirmation needs',
    async () => {
      repository.run(['remote', 'add', 'o', '/nowhere']);
      repository.run(['update-ref', 'refs/remotes/o/main', at(3)]);
      repository.run(['config', 'rebase.updateRefs', 'true']);
      repository.run(['branch', 'other', at(3)]);
      repository.run(['tag', 'v', at(4)]);
      repository.run(['tag', 'old', at(1)]);
      const folder = `${repository.root}/hooks`;
      fs.mkdirSync(folder);
      repository.run(['config', 'core.hooksPath', 'hooks']);
      fs.writeFileSync(`${folder}/commit-msg`, '', { mode: 0o755 });
      fs.writeFileSync(`${folder}/pre-commit`, '', { mode: 0o644 });
      const { preview } = actionsFixture(repository);
      const plan = planOf([at(2)], [at(3), at(4)]);
      const { facts } = await preview('rewrite', { plan });
      expect(facts).toMatchObject({
        pushed: [at(3)],
        messages: ['Commit 3\n\nCommit 4\n'],
        ...{
          isSigned: false,
          losingSignature: [],
          skippedHooks: ['commit-msg'],
        },
      });
    },
  );

  it('go back by an undo, once, while the branch is where it was left', async () => {
    const { actions, preview, run, refusal } = actionsFixture(repository);
    expect(await refusal('undo-rewrite', {})).toBe('nothing-to-undo');
    const plan = planOf([at(3), at(4)]);
    const running = actions.run(await preview('rewrite', { plan }), {});
    const heard: string[] = [];
    running.onStep(({ name }) => heard.push(name));
    await running.answer;
    // Commits in their own place need no merge of files.
    expect(heard).toEqual(['prepare', 'local']);
    const after = repository.head();
    repository.write('0.txt', 'edited');
    const before = repositoryState(repository);
    expect(await run('undo-rewrite', {})).toEqual({
      ...{ kind: 'done', done: { before: after, after: at(4) } },
    });
    const { files, index, commit } = repositoryState(repository);
    expect([files, index]).toEqual([before.files, before.index]);
    expect(commit).toBe(at(4));
    expect(await refusal('undo-rewrite', {})).toBe('nothing-to-undo');
    await run('rewrite', { plan });
    repository.run(['commit', '-q', '-am', 'Later']);
    const later = repository.head();
    expect(await refusal('undo-rewrite', {})).toBe('moved-since');
    expect(repository.head()).toBe(later);
    // Another branch at the same commit is not the one that was rewritten.
    repository.run(['checkout', '-q', '-b', 'other', 'main~1']);
    expect(await refusal('undo-rewrite', {})).toBe('moved-since');
  });

  it('tell of a hook that is an .exe on Windows, where git starts it when there is none without', async () => {
    const hooks = repository.sibling('hooks');
    fs.mkdirSync(hooks);
    for (const name of ['commit-msg.exe', 'post-commit']) {
      fs.writeFileSync(path.join(hooks, name), '', { mode: 0o755 });
    }
    const names = ['pre-commit', 'commit-msg', 'post-commit'];
    const read = (kind: 'windows' | 'linux') =>
      readHooks(repository.worktree(), hooks, names, kind);
    expect(await read('windows')).toEqual(['commit-msg', 'post-commit']);
    expect(await read('linux')).toEqual(['post-commit']);
  });

  it('can go back although a hook was stopped once the branch had moved', async () => {
    const { actions, preview, run } = actionsFixture(repository);
    const plan = planOf([at(3), at(4)]);
    const given = await preview('rewrite', { plan });
    const started = repository.sibling('started');
    const hooks = `${repository.root}/.git/hooks`;
    fs.mkdirSync(hooks, { recursive: true });
    const body = `[ "$1" = committed ] || exit 0; touch '${started}'; sleep 30`;
    const hook = `${hooks}/reference-transaction`;
    fs.writeFileSync(hook, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    const running = actions.run(given, {});
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    expect(running.forceStop(running.step()?.name ?? '')).toBe(true);
    const after = repository.head();
    const answer = await running.answer;
    // Windows has the hook ended and not git, which is through with its work by then. Where that takes too long, git is ended as well.
    if (hasAbility('signals') || answer.kind !== 'done') {
      expect(answer).toMatchObject({ kind: 'cancelled', isForced: true });
    }
    fs.rmSync(hook);
    expect(await run('undo-rewrite', { made: after })).toEqual({
      ...{ kind: 'done', done: { before: after, after: at(4) } },
    });
  });

  it('can still go back when a hook lets no further rewrite move the branch', async () => {
    const { run } = actionsFixture(repository);
    await run('rewrite', { plan: planOf([at(3), at(4)]) });
    const joined = repository.head();
    const hooks = `${repository.root}/.git/hooks`;
    fs.mkdirSync(hooks, { recursive: true });
    const hook = `${hooks}/reference-transaction`;
    const body = '#!/bin/sh\n[ "$1" != prepared ]\n';
    fs.writeFileSync(hook, body, { mode: 0o755 });
    const next = planOf([joined], [at(2)]);
    expect((await run('rewrite', { plan: next })).kind).toBe('failed');
    fs.rmSync(hook);
    expect(await run('undo-rewrite', { made: joined })).toMatchObject({
      ...{ kind: 'done', done: { after: at(4) } },
    });
  });

  it('stay when somebody moves the branch while the new ones are made', async () => {
    const { actions, preview, run } = actionsFixture(repository);
    // An earlier one from the same commit is remembered, and says nothing of this one.
    await run('rewrite', { plan: planOf([at(3), at(4)]) });
    repository.run(['reset', '-q', '--hard', at(4)]);
    const plan = planOf([at(4)], [at(3)]);
    const running = actions.run(await preview('rewrite', { plan }), {});
    let steps = 0;
    running.onStep(() => {
      steps += 1;
      if (steps === 2) {
        repository.run(['update-ref', 'refs/heads/main', at(2)]);
      }
    });
    expect(await running.answer).toMatchObject({ kind: 'failed' });
    expect(repository.head()).toBe(at(2));
  });

  it('stay when the user cancels while the new ones are made', async () => {
    const { actions, preview } = actionsFixture(repository);
    const plan = planOf([at(4)], [at(3)]);
    const running = actions.run(await preview('rewrite', { plan }), {});
    running.onStep(({ kind }) => {
      expect(kind).toBe('compute');
      expect(running.cancel()).toBe(true);
    });
    expect(await running.answer).toMatchObject({ kind: 'cancelled' });
    expect(repository.head()).toBe(at(4));
  });

  it('are remembered until they went back, with what was done to them', async () => {
    const { actions, run, worktree } = actionsFixture(repository);
    const headAt = (commit: string, name = 'main') =>
      ({ kind: 'branch', name, commit }) as const;
    const last = (head: GraphHead = headAt(repository.head())) =>
      actions.lastRewrite(worktree, head);
    expect(last()).toBeUndefined();
    const before = at(4);
    await run('rewrite', { plan: planOf([at(4)], [at(3)]) });
    const ref = 'refs/heads/main';
    const [moved, tip] = [last(), repository.head()];
    expect(moved).toEqual({ ref, before, after: tip, hasJoined: false });
    // Only while the branch is where it was left, as for the undo itself.
    expect(last(headAt(before))).toBeUndefined();
    expect(last(headAt(tip, 'other'))).toBeUndefined();
    expect(last({ kind: 'detached', commit: tip })).toBeUndefined();
    const [three, four] = ['HEAD', 'HEAD~1'].map((name) =>
      repository.text(['rev-parse', name]),
    );
    await run('rewrite', { plan: planOf([four ?? '', three ?? '']) });
    expect(last()).toMatchObject({ before: tip, hasJoined: true });
    await run('undo-rewrite', {});
    expect(last()).toBeUndefined();
  });
});
