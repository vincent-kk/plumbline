// filid:contract AC-graph-view-real
import { actionsFixture } from '@plumbline/core/src/features/graph/actions/__tests__/helpers/actionsFixture';
import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { PageChoices } from '#vscode/features/graph/host';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONFIRMATIONS } from '../lib/operations/confirmations';
import { noteOf } from '../lib/operations/noteOf';
import { outcomeOf } from '../lib/operations/outcomeOf';
import { FACT_CASES, nameOf } from './helpers/facts';

describe('a real operation', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a', '1');
    repository.commit('One');
  });
  afterEach(() => repository.dispose());
  const idOf = (name: string) => repository.text(['rev-parse', name]);
  const git = (...words: string[]) => repository.run(words);
  /** A server that the repository knows as `o`, with the default branch that a clone would tell. */
  const serve = (isDefaultKnown = true) => {
    const address = repository.sibling('server.git');
    git('init', '-q', '--bare', address);
    git('remote', 'add', 'o', address);
    if (isDefaultKnown) {
      git('push', '-q', 'o', 'main');
      git('symbolic-ref', 'refs/remotes/o/HEAD', 'refs/remotes/o/main');
    }
    return repository.adopt('server.git');
  };
  /** Previews, asks, ticks what is needed and what is wanted, runs and tells. */
  const go = async <N extends OperationName>(
    operation: N,
    input: Operations[N]['input'],
    ...wanted: string[]
  ) => {
    const { actions, preview } = actionsFixture(repository);
    const told = await preview(operation, input);
    const { facts } = told;
    const none: PageChoices[N] = Object.assign({});
    const { asked } = FACT_CASES[operation];
    const given = { asked, choice: none, facts, input, nameOf };
    const question = CONFIRMATIONS[operation](given);
    const ticked = question.options.filter(
      ({ isNeeded, label }) =>
        isNeeded || wanted.some((one) => label.startsWith(one)),
    );
    const choice: Operations[N]['choice'] = Object.assign(
      {},
      question.chooses,
      ...ticked.map((option) => option.choice),
    );
    const answer = await actions.run(told, choice).answer;
    if (answer.kind === 'needs-input' || answer.kind === 'cancelled') {
      throw new Error('no test here needs a terminal or is stopped');
    }
    const outcome = outcomeOf({ operation, input, facts, answer }, nameOf);
    const copied = [...new Set(outcome.found.map(({ id }) => id))];
    return { answer, copied, outcome, question };
  };
  const side = (...files: string[]) => {
    git('checkout', '-q', '-b', 'side');
    files.forEach((name) => repository.write(name, name));
    const id = repository.commit('Side');
    git('checkout', '-q', 'main');
    return id;
  };

  it('gives a deleted branch although its remote refused', async () => {
    const server = serve();
    const id = side('b');
    git('push', '-q', '-u', 'o', 'side');
    server.run(['update-ref', 'refs/heads/side', idOf('main')]);
    const input = { branch: 'side' };
    const told = await go('delete-branch', input, 'Also delete');
    expect(repository.text(['branch', '--list', 'side'])).toBe('');
    expect(told.outcome.text).toMatch(
      /^Deleted .side. here\. The branch on the remote changed since .* stays there\. Fetch first/,
    );
    expect(told.copied).toEqual([id]);
    // What git said is for the log.
    const note = noteOf(told.outcome, 1);
    expect(note.text).not.toContain('stale info');
    expect(note.output).toContain('stale info');
    expect(note.buttons.map(({ label }) => label)).toContain('Fetch');
  });

  it.each([
    ['refs/heads/team/*', 'refs/remotes/o/*', 'team/topic'],
    ['refs/heads/*', 'refs/remotes/mirror/*', 'topic'],
  ])(
    'pushes to the branch that the question names, with %s kept as %s',
    async (there, here, name) => {
      const server = serve(false);
      git('config', 'remote.o.fetch', `+${there}:${here}`);
      git('push', '-q', 'o', `main:refs/heads/${name}`);
      git('fetch', '-q', 'o');
      git('checkout', '-q', '-b', 'own');
      git('config', 'branch.own.remote', 'o');
      git('config', 'branch.own.merge', `refs/heads/${name}`);
      repository.write('b', '1');
      const mine = repository.commit('Mine');
      const { question } = await go('push-branch', { branch: 'own' });
      expect(question.title).toBe(`Push “own” to “o/${name}”?`);
      expect(question.changes).toEqual(['Sends 1 commit']);
      const refs = ['for-each-ref', '--format=%(refname) %(objectname)'];
      expect(server.text(refs)).toBe(`refs/heads/${name} ${mine}`);
    },
  );

  it('says that the remote had lost a branch already, and gives where it was', async () => {
    const server = serve();
    const id = side('b');
    git('push', '-q', '-u', 'o', 'side');
    git('branch', '-f', 'side', 'main');
    server.run(['update-ref', '-d', 'refs/heads/side']);
    const both = await go('delete-branch', { branch: 'side' }, 'Also delete');
    expect(both.outcome).toMatchObject({ tone: 'done' });
    expect(both.outcome.text).toMatch(
      /^Deleted .side. here\. On the remote it was deleted already$/,
    );
    expect(both.copied).toEqual([idOf('main'), id]);
    git('push', '-q', 'o', `${id}:refs/heads/side`);
    server.run(['update-ref', '-d', 'refs/heads/side']);
    const remoteBranch = 'refs/remotes/o/side';
    const there = await go('delete-remote-branch', { remoteBranch });
    expect(there.outcome.text).toMatch(
      /^.o\/side. was deleted on the remote already, and is now gone here too$/,
    );
    expect(there.copied).toEqual([id]);
  });

  it('says that the remote has more than a merged branch, and gives both ends', async () => {
    serve();
    const more = side('b');
    git('push', '-q', '-u', 'o', 'side');
    git('branch', '-f', 'side', 'main');
    const input = { branch: 'side' };
    const told = await go('delete-branch', input, 'Also delete');
    expect(told.question.isHard).toBe(true);
    expect(told.question.changes.join()).toContain(more.slice(0, 7));
    expect(told.copied).toEqual([idOf('main'), more]);
  });

  it('leaves the remote branch as long as it can be the default one', async () => {
    serve(false);
    side('b');
    git('push', '-q', '-u', 'o', 'side');
    const input = { branch: 'side' };
    const { question } = await go('delete-branch', input);
    expect(question.options.map(({ choice }) => choice)).not.toContainEqual({
      alsoOnRemote: true,
    });
    expect(question.changes.join()).toMatch(/.o\/side. stays: nothing here/);
    expect(repository.text(['branch', '--list', '-r'])).toContain('o/side');
  });

  it('gives the way back to commits that were made on no branch', async () => {
    side('b');
    git('checkout', '-q', '--detach');
    // Its commit is where the branch is, so nothing is out of sight.
    const same = await go('switch-branch', { branch: 'main' });
    expect(same.copied).toEqual([]);
    git('checkout', '-q', '--detach');
    repository.write('a', '2');
    const loose = repository.commit('Loose');
    const switched = await go('switch-branch', { branch: 'side' });
    expect(switched.question.changes).toEqual([]);
    expect(switched.outcome.facts.join()).toContain('HEAD was at');
    expect(switched.copied).toEqual([loose]);
    git('checkout', '-q', loose);
    const away = await go('check-out-commit', { commit: idOf('main') });
    expect(away.copied).toEqual([loose]);
    git('checkout', '-q', 'main');
    const from = await go('switch-branch', { branch: 'side' });
    expect(from.copied).toEqual([]);
  });

  it('counts what a hard reset discards, and gives where the branch was', async () => {
    repository.write('a', '2');
    const tip = repository.commit('Two');
    repository.write('a', '3');
    const input = { commit: idOf('HEAD~1'), mode: 'hard' } as const;
    const { copied, question } = await go('reset', input);
    expect(question.changes).toEqual(['1 file has uncommitted changes']);
    expect(copied).toEqual([tip]);
  });

  it('shows what git said when an abort did not go back', async () => {
    git('checkout', '-q', '-b', 'side');
    for (const text of ['2', '3']) {
      repository.write('a', text);
      repository.commit(text);
    }
    git('checkout', '-q', 'main');
    repository.write('a', '4');
    repository.commit('Main');
    const pick = () =>
      repository.run(['cherry-pick', 'main..side'], { allowFail: true });
    pick();
    expect((await go('abort', {})).outcome).toMatchObject({ isTold: false });
    pick();
    repository.write('a', '5');
    repository.commit('Own');
    const { outcome } = await go('abort', {});
    expect(outcome).toMatchObject({
      ...{ tone: 'attention', text: 'Aborted the cherry-pick', isTold: true },
      said: expect.stringContaining('You seem to have moved HEAD'),
    });
  });

  it('gives where HEAD was when a rebase is aborted', async () => {
    git('checkout', '-q', '-b', 'side');
    repository.write('a', '2');
    const tip = repository.commit('Side');
    git('checkout', '-q', 'main');
    repository.write('a', '3');
    const main = repository.commit('Main');
    repository.run(['rebase', 'main', 'side'], { allowFail: true });
    const { copied, outcome } = await go('abort', {});
    expect(repository.head()).toBe(tip);
    expect(outcome.text).toBe('Aborted the rebase');
    expect(copied).toEqual([main]);
  });

  it('repeats why git dropped no commit', async () => {
    repository.write('b', '1');
    const commit = repository.commit('Two');
    repository.write('a', '2');
    const { answer, outcome } = await go('drop-commit', { commit });
    expect(answer.kind).toBe('failed');
    expect(outcome.text).toBe('Drop Commit failed');
    expect(outcome.said).toContain('unstaged changes');
    expect(repository.head()).toBe(commit);
  });

  it('gives a stash that was dropped', async () => {
    repository.write('a', '2');
    await go('push-stash', {});
    const stash = idOf('stash@{0}');
    const { copied, question } = await go('drop-stash', { stash });
    expect(question.isHard).toBe(true);
    expect(copied).toEqual([stash]);
  });

  it.each([
    ['apply-stash', /^Applied .+\. Dropping it failed/],
    [
      'branch-from-stash',
      /^Created .made. from .+\. Dropping the stash failed/,
    ],
  ] as const)(
    'says what %s has done although the stash could not be dropped',
    async (operation, text) => {
      repository.write('a', '2');
      git('stash', 'push', '-q');
      // As another git that is at the list, or was ended there.
      repository.write('.git/refs/stash.lock', '');
      const input = { stash: idOf('stash@{0}'), name: 'made' };
      const { answer, outcome } = await go(operation, input, 'Drop');
      expect(answer.kind).toBe('failed');
      expect(outcome.text).toMatch(text);
    },
  );

  it('repeats what git said when it made the branch of a stash and could not apply that', async () => {
    repository.write('new', 'stashed');
    git('stash', 'push', '-q', '-u');
    const stash = idOf('stash@{0}');
    repository.write('new', 'mine');
    const { outcome } = await go('branch-from-stash', { stash, name: 'made' });
    expect(repository.text(['branch', '--show-current'])).toBe('made');
    expect(idOf('stash@{0}')).toBe(stash);
    expect(outcome.text).toBe('Create Branch from Stash failed');
    expect(outcome.said).toContain('new branch');
  });

  it('pulls as the setting says, without asking for a way', async () => {
    serve();
    git('push', '-q', '-u', 'o', 'main');
    git('checkout', '-q', '-b', 'there');
    repository.write('b', '1');
    repository.commit('There');
    git('push', '-q', 'o', 'there:main');
    git('checkout', '-q', 'main');
    repository.write('c', '1');
    const own = repository.commit('Own');
    git('config', 'pull.rebase', 'true');
    const { answer, copied, question } = await go('pull', {});
    expect(question.options).toEqual([]);
    expect([answer.kind, copied]).toEqual(['done', [own]]);
  });

  it('gives every branch that a rebase has moved', async () => {
    side('z');
    repository.write('b', '1');
    const along = repository.commit('B');
    git('branch', 'along');
    repository.write('c', '1');
    const end = repository.commit('C');
    git('config', 'rebase.updateRefs', 'true');
    const input = { ref: 'refs/heads/side' };
    const { copied, outcome } = await go('rebase', input);
    expect(copied).toEqual([end, along]);
    expect(outcome.facts.join()).toMatch(/.along. was at/);
  });
});
