// filid:contract AC-graph-host-repositories
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { pageFixture } from './helpers/pageFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('which repository a page shows', () => {
  let one: TestRepository;
  let two: TestRepository;
  let page: Awaited<ReturnType<typeof pageFixture>>;
  beforeEach(async () => {
    [one, two] = [TestRepository.create(), TestRepository.create()];
    for (const [repository, count] of [
      [one, 3],
      [two, 1],
    ] as const) {
      for (let at = 0; at < count; at++) {
        repository.write('a.txt', `${at}`);
        repository.commit(`Commit ${at}`);
      }
    }
    page = await pageFixture([one, two]);
  });
  afterEach(() => {
    page.graph.close();
    one.dispose();
    two.dispose();
  });
  const rows = () => page.last('state')?.state.rows;
  const choose = async (place: number) => {
    page.said.length = 0;
    await page.say('choose-repository', { place });
    page.setToken(page.last('opened')?.token ?? '');
  };

  it('looks again for a repository when it is seen again without one', async () => {
    const none = await pageFixture([]);
    none.graph.setVisible(false);
    none.host.vscode.repositories = [one.worktree()];
    none.graph.setVisible(true);
    await none.host.quiet();
    expect(none.last('opened')).toMatchObject({ place: 0 });
    expect(none.last('state')?.state.rows).toBe(3);
    none.graph.close();
  });

  it('says why there is none, and looks again when the user comes back', async () => {
    const none = await pageFixture([]);
    none.host.vscode.unfound = 'git-missing';
    none.graph.workChanged();
    await none.host.quiet();
    expect(none.last('opened')).toMatchObject({
      ...{ repositories: [], unfound: 'git-missing' },
    });
    none.said.length = 0;
    none.graph.workChanged();
    await none.host.quiet();
    // Nothing is another, and what is told again would take the focus.
    expect(none.said).toEqual([]);
    none.host.vscode.unfound = undefined;
    none.host.vscode.repositories = [one.worktree()];
    none.graph.workChanged();
    await none.host.quiet();
    expect(none.last('opened')).toMatchObject({ place: 0 });
    expect(none.last('opened')).not.toHaveProperty('unfound');
    expect(none.last('state')?.state.rows).toBe(3);
    none.graph.close();
  });

  it('comes back to the one of before once git can find it, by whatever way the user comes', async () => {
    await choose(1);
    const { key = '' } = page.last('opened') ?? {};
    for (const comeBack of ['window', 'tab']) {
      const next = await pageFixture([]);
      next.graph.remember(key);
      next.host.vscode.unfound = 'killed';
      await next.ready();
      next.host.vscode.unfound = undefined;
      next.host.vscode.repositories = page.host.vscode.repositories;
      if (comeBack === 'window') {
        next.graph.workChanged();
      } else {
        next.graph.setVisible(false);
        next.graph.setVisible(true);
      }
      await next.host.quiet();
      expect(next.last('opened'), comeBack).toMatchObject({ place: 1, key });
      next.graph.close();
    }
  });

  it('says that another one could not be looked for, and has it once it can be', async () => {
    const all = page.host.vscode.repositories;
    page.host.vscode.repositories = all.slice(1);
    page.host.vscode.unfound = 'killed';
    await page.ready();
    expect(page.last('opened')).toMatchObject({ place: 0, unfound: 'killed' });
    page.said.length = 0;
    page.host.vscode.repositories = all;
    page.host.vscode.unfound = undefined;
    page.graph.workChanged();
    await page.host.quiet();
    expect(page.last('opened')).toBeUndefined();
    const told = page.last('repositories');
    expect(told).toMatchObject({ place: 1 });
    expect(told).not.toHaveProperty('unfound');
    expect(told?.repositories).toHaveLength(2);
  });

  it('stays with the one it shows when the one that is picked is gone', async () => {
    await choose(1);
    const three = TestRepository.create();
    const shown = page.host.vscode.repositories.slice(1);
    page.host.vscode.repositories = [three.worktree(), ...shown];
    await choose(0);
    expect(page.last('opened')).toMatchObject({ place: 1 });
    expect(rows()).toBe(1);
    three.dispose();
  });

  it('tells of others when all is read again, and stays where it is', async () => {
    const three = TestRepository.create();
    page.said.length = 0;
    await page.say('refresh');
    expect(page.last('repositories')).toBeUndefined();
    const [first, second] = page.host.vscode.repositories;
    const all = [three.worktree(), first, second].filter(
      (wt) => wt !== undefined,
    );
    page.host.vscode.repositories = all;
    await page.say('refresh');
    const names = all.map(({ root }) => root.split('/').at(-1));
    expect(page.last('repositories')).toEqual({
      ...{ kind: 'repositories', repositories: names, place: 1 },
    });
    expect(page.last('opened')).toBeUndefined();
    // The places are those of the new list from now on.
    await choose(2);
    expect(page.last('opened')).toMatchObject({ place: 2 });
    expect(rows()).toBe(1);
    // The one that is shown can be gone too.
    page.host.vscode.repositories = all.slice(1, 2);
    page.said.length = 0;
    await page.say('refresh');
    expect(page.last('opened')).toMatchObject({ place: 0 });
    expect(rows()).toBe(3);
    three.dispose();
  });

  it('begins with the one that it showed before the window was closed', async () => {
    await choose(1);
    const { key = '' } = page.last('opened') ?? {};
    const next = await pageFixture([]);
    next.host.vscode.repositories = page.host.vscode.repositories;
    next.graph.remember(key);
    await next.ready();
    expect(next.last('opened')).toMatchObject({ place: 1, key });
    // What it shows now comes before that.
    await next.say('choose-repository', { place: 0 });
    await next.ready();
    expect(next.last('opened')).toMatchObject({ place: 0 });
    // One that is not in this window any more is none.
    next.graph.close();
    next.graph.remember('0'.repeat(64));
    next.graph.setVisible(true);
    await next.ready();
    expect(next.last('opened')).toMatchObject({ place: 0 });
    next.graph.close();
  });

  it('goes by the last answer when another one is opened meanwhile', async () => {
    const three = TestRepository.create();
    const all = [three.worktree(), ...page.host.vscode.repositories];
    page.host.vscode.repositories = all;
    page.said.length = 0;
    void page.say('refresh');
    // It is among the old ones that the page picks.
    await page.say('choose-repository', { place: 1 });
    expect(page.last('repositories')).toBeUndefined();
    expect(page.last('opened')).toMatchObject({ place: 2 });
    three.dispose();
  });
});
