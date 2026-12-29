// filid:contract AC-history-sides-bound
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { ofVersion } from '#tools/__tests__/helpers/ofVersion';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { listFileHistory } from '../lib/listFileHistory';

const WHOLE = { commits: 100, calls: 100 };
const bounds = vi.hoisted(() => ({ commits: 100, calls: 100 }));
vi.mock('../constants/sideWalk', async (original) => ({
  ...(await original<object>()),
  get WALKED_COMMITS_MAX() {
    return bounds.commits;
  },
  get WALK_CALLS_MAX() {
    return bounds.calls;
  },
}));

describe('a walk through a history that is too long for it', () => {
  let repository: TestRepository;
  const ALL = ['new.txt 4', 'new.txt 3', 'new.txt 2', 'old.txt 2', 'old.txt 1'];
  afterEach(() => {
    Object.assign(bounds, WHOLE);
    repository.dispose();
  });

  /** Five commits, of which the third renames the file. */
  const list = async () => {
    repository = TestRepository.create();
    for (const summary of ALL.toReversed()) {
      const [name = '', text = ''] = summary.split(' ');
      if (name === 'new.txt' && text === '2') {
        repository.run(['mv', 'old.txt', name]);
      }
      repository.write(name, `${'line\n'.repeat(9)}${text}\n`);
      repository.commit(summary);
    }
    const listed = await listFileHistory(
      ofVersion(testRunner(), '2.50.0'),
      ...([repository.worktree(), repository.head()] as const),
      ...([Buffer.from('new.txt'), 200] as const),
    );
    return (
      listed.ok && {
        truncated: listed.value.truncated,
        names: listed.value.entries.map(({ summary }) => summary),
      }
    );
  };

  it('lists all where no bound is met', async () => {
    expect(await list()).toEqual({ truncated: false, names: ALL });
  });

  it('lists the newest commits, and says that there may be more, behind the last commit it reads', async () => {
    bounds.commits = 4;
    expect(await list()).toEqual({ truncated: true, names: ALL.slice(0, 4) });
  });

  it('does so too after the last call it may make', async () => {
    bounds.calls = 2;
    expect(await list()).toEqual({ truncated: true, names: ALL.slice(0, 3) });
  });
});
