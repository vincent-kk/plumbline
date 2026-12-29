// filid:contract AC-graph-host-branches
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { createReading, type Reading } from '../lib/reading/createReading';
import { requestOf } from '../lib/reading/requestOf';
import type { GraphFilters, GraphForm } from '../types/graphForm';
import type { HostMessage } from '../types/hostMessage';
import { FILTERS, FORM } from './helpers/everyRow';
import { hostFixture } from './helpers/hostFixture';

describe('the branches that the page can choose from', () => {
  let repository: TestRepository;
  let host: ReturnType<typeof hostFixture>;
  let said: HostMessage[];
  let reading: Reading;
  let first: string;
  let second: string;
  const request = (
    form: Partial<GraphForm> = {},
    filters: Partial<GraphFilters> = {},
  ) =>
    requestOf(
      repository.worktree(),
      { ...FILTERS, ...filters },
      { ...FORM, ...form },
    );
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    first = repository.commit('One');
    repository.write('a.txt', '2');
    second = repository.commit('Two');
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/o/main', first]);
    repository.run(['update-ref', 'refs/remotes/loose', first]);
    repository.run(['branch', '-q', '-u', 'o/main']);
    repository.run(['branch', 'side', first]);
    host = hostFixture();
    said = [];
    reading = createReading(
      ...([host.deps, repository.worktree(), request()] as const),
      (message) => said.push(message),
    );
  });
  afterEach(() => {
    reading.dispose();
    repository.dispose();
  });
  const told = () =>
    said.splice(0).filter((message) => message.kind === 'branches');
  const show = async () => {
    reading.setVisible(true);
    await host.quiet();
  };
  const all = () => ({
    kind: 'branches',
    current: 'refs/heads/main',
    branches: [
      {
        ...{ ref: 'refs/heads/main', name: 'main', commit: second },
        upstream: 'refs/remotes/o/main',
      },
      { ref: 'refs/heads/side', name: 'side', commit: first },
      {
        ...{ ref: 'refs/remotes/loose', name: 'loose', commit: first },
        remote: '',
      },
      {
        ...{ ref: 'refs/remotes/o/main', name: 'main', commit: first },
        remote: 'o',
      },
    ],
  });

  it('are all of them, told once, whatever is chosen or hidden, and without a call of git', async () => {
    await show();
    expect(told()).toEqual([all()]);
    host.called();
    reading.choose(request({ onlyBranches: ['refs/heads/side'] }));
    await host.quiet();
    reading.choose(request({}, { hidesRemote: true }));
    await host.quiet();
    reading.choose(request());
    await host.quiet();
    expect(told()).toEqual([]);
    expect(host.called()).not.toContain('for-each-ref');
  });

  it('are told again when one comes, moves or goes, also one that the graph does not show', async () => {
    await show();
    reading.choose(request({ onlyBranches: ['refs/heads/main'] }));
    await host.quiet();
    said.length = 0;
    const listed = async () => {
      host.change({ refs: true });
      await host.quiet();
      const [one, ...more] = told();
      expect(more).toEqual([]);
      return one?.branches.map(({ commit, name }) => [name, commit]);
    };
    const others = [
      ['loose', first],
      ['main', first],
    ];
    repository.run(['branch', '-q', '-f', 'side', second]);
    expect(await listed()).toEqual([
      ...[['main', second], ['side', second], ...others],
    ]);
    repository.run(['branch', '-q', '-D', 'side']);
    expect(await listed()).toEqual([['main', second], ...others]);
    // As after a fetch that brought nothing.
    expect(await listed()).toBeUndefined();
  });

  it('tell which of them another worktree has', async () => {
    const other = repository.sibling('other');
    repository.run(['worktree', 'add', '-q', other, 'side']);
    await show();
    const [one] = told();
    expect(one?.branches.map(({ otherWorktree }) => otherWorktree)).toEqual([
      ...[undefined, other, undefined, undefined],
    ]);
  });

  it('name no present one while HEAD is on a commit', async () => {
    repository.run(['checkout', '-q', '--detach']);
    await show();
    const [one] = told();
    expect(one?.branches).toHaveLength(4);
    expect(one).not.toHaveProperty('current');
  });

  it('are told whole to a page that was made anew, and to none before they are known', async () => {
    reading.tellAgain();
    expect(told()).toEqual([]);
    await show();
    said.length = 0;
    host.called();
    reading.tellAgain();
    expect(told()).toEqual([all()]);
    expect(host.called()).toEqual([]);
  });
});
