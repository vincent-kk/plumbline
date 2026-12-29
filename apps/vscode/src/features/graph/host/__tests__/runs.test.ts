// filid:contract AC-graph-host-runs
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { runsFixture } from './helpers/runsFixture';

describe('an operation that the page asks for', () => {
  let repository: TestRepository;
  let page: Awaited<ReturnType<typeof runsFixture>>;
  beforeEach(async () => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    for (const text of ['1', '2', '3']) {
      repository.write(`${text}.txt`, text);
      repository.commit(`Commit ${text}`);
    }
    page = await runsFixture(repository);
  });
  afterEach(() => {
    page.dispose();
    repository.dispose();
  });
  const hasBegun = () => fs.existsSync(repository.sibling('begun'));
  /** Has a switch wait in a hook until it may go on. */
  const holdHook = (exitCode = 0) => {
    const [begun, go] = ['begun', 'go'].map((name) => repository.sibling(name));
    const hooks = `${repository.root}/.git/hooks`;
    fs.mkdirSync(hooks, { recursive: true });
    const script = `#!/bin/sh\n: > '${begun}'\nwhile [ ! -e '${go}' ]; do sleep 0.05; done\nexit ${exitCode}\n`;
    fs.writeFileSync(`${hooks}/post-checkout`, script, { mode: 0o755 });
    return () => fs.writeFileSync(go!, '');
  };
  const hard = (row: number) => ({ ...page.row(row), mode: 'hard' }) as const;

  it('reaches no other commit than the one the page holds', async () => {
    const before = repository.head();
    page.host.called();
    const [first, second] = [page.row(0), page.row(1)];
    const asked = { row: second.row, commit: first.commit, mode: 'hard' };
    const answer = await page.ask('reset', { ...asked, mode: 'hard' });
    expect(answer).toMatchObject({ kind: 'refused', reason: 'stale-graph' });
    // Rows are numbered anew with each graph.
    const older = await page.ask('reset', hard(1), 1_000);
    expect(older).toMatchObject({ kind: 'refused', reason: 'stale-graph' });
    expect([page.host.called(), repository.head()]).toEqual([[], before]);
    const end = await page.whole('reset', hard(1), {});
    expect(end).toMatchObject({ answer: { kind: 'done' } });
    expect(repository.head()).toBe(second.commit);
  });

  it('takes back only the rewrite that the page was told of', async () => {
    const joinLast = async () => {
      const groups = [{ commits: [page.row(1), page.row(0)] }];
      await page.whole('rewrite', { groups }, {});
      return page.last('undo');
    };
    const moved = [{ commits: [page.row(0)] }, { commits: [page.row(1)] }];
    const start = repository.head();
    await page.whole('rewrite', { groups: moved }, {});
    const first = page.last('undo');
    const tip = repository.head();
    expect(first).toEqual({ kind: 'undo', of: 'move', commit: tip });
    const second = await joinLast();
    const joined = repository.head();
    expect(second).toEqual({ kind: 'undo', of: 'join', commit: joined });
    expect(await page.ask('undo-rewrite', { commit: tip })).toMatchObject({
      ...{ kind: 'preview', refusal: { reason: 'moved-since' } },
    });
    expect(repository.head()).toBe(joined);
    await page.whole('undo-rewrite', { commit: joined }, {});
    expect(repository.head()).toBe(tip);
    expect(page.last('undo')).toEqual({ kind: 'undo' });
    expect(tip).not.toBe(start);
  });

  it('has no undo once the branch went on', async () => {
    const groups = [{ commits: [page.row(1), page.row(0)] }];
    await page.whole('rewrite', { groups }, {});
    expect(page.last('undo')?.of).toBe('join');
    page.said.length = 0;
    repository.run(['branch', 'beside']);
    page.host.change({ refs: true });
    await page.host.quiet();
    expect(page.last('undo')).toBeUndefined();
    repository.write('later.txt', '1');
    repository.commit('Later');
    page.host.change({ refs: true, head: true });
    await page.host.quiet();
    expect(page.last('undo')).toEqual({ kind: 'undo' });
  });

  it('tells its end to the next page when the one before was closed', async () => {
    repository.run(['branch', 'side', 'HEAD~1']);
    page.host.change({ refs: true });
    await page.host.quiet();
    const go = holdHook();
    const input = { ref: 'refs/heads/side' };
    const asked = await page.ask('switch-branch', input);
    const preview = asked && 'preview' in asked ? asked.preview : 0;
    expect(page.start('switch-branch', preview, {})).toBe('done');
    await expect.poll(() => page.last('step')).toBeDefined();
    const step = page.last('step');
    expect(step).toMatchObject({
      ...{ operation: 'switch-branch', input: { branch: 'side' }, preview },
      ...{ step: { name: 'local' }, canCancel: false, canForceStop: true },
    });
    page.said.length = 0;
    page.closePage();
    expect(page.runs.count()).toBe(1);
    // One that is opened meanwhile hears where it is.
    page.openPage();
    expect(page.said).toEqual([step]);
    page.said.length = 0;
    page.closePage();
    // The window waits for this before it closes.
    let isOver = false;
    const rest = page.runs.rest().then(() => (isOver = true));
    await page.host.quiet();
    expect(isOver).toBe(false);
    go();
    await rest;
    expect(repository.text(['branch', '--show-current'])).toBe('side');
    expect(page.runs.count()).toBe(0);
    expect(page.last('run-ended')).toBeUndefined();
    page.openPage();
    expect(page.said).toEqual([
      {
        ...{ kind: 'run-ended', isLate: true, run: step?.run, preview },
        ...{ operation: 'switch-branch', input: { branch: 'side' } },
        facts: expect.objectContaining({ commit: expect.any(String) }),
        answer: { kind: 'done', done: {} },
      },
    ]);
    page.openPage();
    expect(page.said).toEqual([]);
  });

  it('has an end also when the repository cannot be found after it', async () => {
    const go = holdHook(1);
    const asked = await page.ask('check-out-commit', page.row(1));
    const preview = asked && 'preview' in asked ? asked.preview : 0;
    page.start('check-out-commit', preview, {});
    await expect.poll(hasBegun).toBe(true);
    // Without this file git finds no repository there. Windows renames no folder in which a program stands, as git does now.
    const head = `${repository.root}/.git/HEAD`;
    fs.renameSync(head, `${head}-away`);
    go();
    const end = await page.ended();
    fs.renameSync(`${head}-away`, head);
    expect(end).toMatchObject({ preview, answer: { kind: 'unknown' } });
    expect(page.runs.count()).toBe(0);
  });

  it('tells nothing to a page that was closed while it was asked for', async () => {
    const asked = page.ask('reset', hard(1));
    page.said.length = 0;
    page.closePage();
    await asked;
    expect(page.said).toEqual([]);
  });

  it('needs its own preview, the last one, once', async () => {
    const [older, newer] = [
      await page.ask('reset', hard(1)),
      await page.ask('reset', { ...page.row(1), mode: 'soft' }),
    ].map((answer) => (answer && 'preview' in answer ? answer.preview : 0));
    const before = repository.head();
    expect([
      page.start('reset', older ?? 0, {}),
      page.start('revert', newer ?? 0, {}),
    ]).toEqual(['no-preview', 'no-preview']);
    expect(repository.head()).toBe(before);
    expect(page.start('reset', newer ?? 0, {})).toBe('done');
    expect(page.start('reset', newer ?? 0, {})).toBe('no-preview');
    expect(await page.ended()).toMatchObject({ input: { mode: 'soft' } });
  });

  it('cannot be run by a preview that came late, after a newer one', async () => {
    let release = () => {};
    page.slow.set('revert', new Promise((done) => (release = done)));
    const older = page.ask('revert', page.row(0));
    const newer = await page.ask('reset', hard(1));
    release();
    await older;
    const late = page.said.findLast(
      (one) => one.kind === 'preview' && one.operation === 'revert',
    );
    const [first, second] = [late, newer].map((one) =>
      one && 'preview' in one ? one.preview : 0,
    );
    expect(page.start('revert', first ?? 0, {})).toBe('no-preview');
    expect(page.start('reset', second ?? 0, {})).toBe('done');
    await page.ended();
  });

  it('is not forced where the facts tell of no loss', async () => {
    repository.run(['branch', 'merged', 'HEAD~1']);
    repository.run(['checkout', '-q', '-b', 'side', 'HEAD~1']);
    repository.write('side.txt', '1');
    repository.commit('Side');
    repository.run(['checkout', '-q', 'main']);
    page.host.change({ refs: true });
    await page.host.quiet();
    const [merged, side] = ['merged', 'side'].map((name) => ({
      ref: `refs/heads/${name}`,
    }));
    const del = 'delete-branch';
    const none = { ref: '' };
    expect(await page.whole(del, merged ?? none, { force: true })).toBe(
      'wrong-choice',
    );
    expect(await page.whole(del, side ?? none, { alsoOnRemote: true })).toBe(
      'wrong-choice',
    );
    const end = await page.whole(del, side ?? none, { force: true });
    expect(end).toMatchObject({ answer: { kind: 'done' } });
    expect(repository.text(['branch', '--format=%(refname:short)'])).toBe(
      'main\nmerged',
    );
  });

  it('is not chosen for the remote where the remote branch stays', async () => {
    const address = repository.sibling('server.git');
    repository.run(['clone', '-q', '--bare', '.', address]);
    repository.run(['remote', 'add', 'o', address]);
    repository.run(['branch', 'side']);
    repository.run(['push', '-q', 'o', 'side']);
    repository.run(['fetch', '-q', 'o']);
    repository.run(['branch', '-q', '-u', 'o/side', 'side']);
    repository.run(['branch', '-q', '--track', 'made', 'o/side']);
    page.host.change({ refs: true });
    await page.host.quiet();
    const input = (name: string) => ({ ref: `refs/heads/${name}` });
    const choice = { alsoOnRemote: true };
    expect(await page.whole('delete-branch', input('made'), choice)).toBe(
      'wrong-choice',
    );
    expect(
      await page.whole('delete-branch', input('side'), choice),
    ).toMatchObject({ answer: { kind: 'done' } });
  });

  it('tells a failed read and gives nothing to run', async () => {
    const input = hard(1);
    fs.renameSync(`${repository.root}/.git`, `${repository.root}/gone`);
    const answer = await page.ask('reset', input);
    fs.renameSync(`${repository.root}/gone`, `${repository.root}/.git`);
    expect(answer).toMatchObject({ kind: 'preview', operation: 'reset' });
    expect(answer).toHaveProperty('error');
    expect(answer).not.toHaveProperty('preview');
  });
});
