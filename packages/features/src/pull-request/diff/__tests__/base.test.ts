// filid:contract AC-pr-diff-base
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PullFacts } from '@plumbline/tools/github';
import { pullFixture, WORK } from './helpers/pullFixture';

type Fixture = ReturnType<typeof pullFixture>;

const FILES = ['a.txt', 'n.txt'];

/** Each way changes the server and gives what GitHub would say. */
const WAYS: readonly [string, (made: Fixture) => Partial<PullFacts>][] = [
  ['open', () => ({})],
  ['closed', () => ({ state: 'closed' })],
  [
    'open with the new base merged in',
    ({ server }) => {
      server.run(['checkout', '-q', 'work']);
      server.run(['merge', '-q', '--no-edit', 'main']);
      return { head: server.head() };
    },
  ],
  [
    'open on a branch that was deleted',
    ({ server, addFile }) => {
      server.run(['checkout', '-q', '-b', 'release']);
      const commit = addFile(server, 'release.txt', 1);
      server.run(['checkout', '-q', 'main']);
      server.run(['branch', '-q', '-D', 'release']);
      return { base: { name: 'release', commit } };
    },
  ],
  [
    'merged by a commit',
    ({ server }) => {
      server.run(['merge', '-q', '--no-ff', '--no-edit', 'work']);
      const merge = server.head();
      return { state: 'merged', merge, base: { name: 'main', commit: merge } };
    },
  ],
  [
    'merged by a commit made on its own branch',
    ({ server }) => {
      server.run(['checkout', '-q', 'work']);
      server.run(['merge', '-q', '--no-ff', '--no-edit', 'main']);
      const merge = server.head();
      return { state: 'merged', merge, base: { name: 'main', commit: merge } };
    },
  ],
  [
    'merged by a squash',
    ({ server }) => {
      server.run(['merge', '-q', '--squash', 'work']);
      return { state: 'merged', merge: server.commit('Squash') };
    },
  ],
  [
    'merged by a rebase',
    ({ server }) => {
      server.run(['cherry-pick', 'main..work']);
      return { state: 'merged', merge: server.head() };
    },
  ],
  [
    'merged by a push of its own commits',
    ({ head, start }) => ({
      state: 'merged',
      merge: head,
      base: { name: 'main', commit: start },
    }),
  ],
  [
    'merged by a commit GitHub does not name',
    () => ({ state: 'merged', merge: undefined }),
  ],
];

describe('a pull request', () => {
  let made: Fixture;
  beforeEach(() => (made = pullFixture()));
  afterEach(() => made.dispose());

  it.each(WAYS)('%s has the files and lines of GitHub', async (_, change) => {
    const facts = made.facts(change(made));
    const { opened } = await made.open([facts]);
    expect(opened).toMatchObject({ ok: true, value: { facts } });
    const diff = opened.ok ? opened.value : undefined;
    expect(diff?.files.map(({ path }) => path)).toEqual(FILES);
    expect(diff).not.toHaveProperty('differs');
    expect(WORK).toMatchObject({ files: diff?.files.length });
  });

  it('is compared through both sides of a merge that is not its own', async () => {
    const { server, first } = made;
    server.run(['merge', '-q', '--no-ff', '--no-edit', first]);
    const facts = made.facts({ state: 'merged', merge: server.head() });
    const { opened } = await made.open([facts]);
    expect(opened).toMatchObject({ ok: true, value: { base: first } });
  });

  it('whose commits are in the base already is not shown as an empty diff', async () => {
    const { head } = made;
    const base = { name: 'main', commit: head };
    for (const extra of [{ base }, { base, merge: head }]) {
      const facts = made.facts(extra);
      expect((await made.open([facts])).opened).toEqual({
        ok: false,
        error: { kind: 'base-not-found' },
        facts,
      });
    }
  });

  it('without a common commit has no base', async () => {
    const { server } = made;
    server.run(['checkout', '-q', '--orphan', 'other']);
    const facts = made.facts({
      base: { name: 'other', commit: server.commit('Other') },
    });
    expect((await made.open([facts])).opened).toMatchObject({
      ok: false,
      error: { kind: 'base-not-found' },
    });
  });

  it('merged by a commit of several branches has its own files', async () => {
    const { server, addFile } = made;
    server.run(['checkout', '-q', '-b', 'third', 'main']);
    addFile(server, 'third.txt', 1);
    server.run(['checkout', '-q', 'main']);
    server.run(['merge', '-q', '--no-edit', 'third', 'work']);
    const facts = made.facts({ state: 'merged', merge: server.head() });
    const { opened } = await made.open([facts]);
    expect(opened).toMatchObject({ ok: true, value: { base: made.start } });
  });

  it('is told to be one of several when each branch had merged the other', async () => {
    const { main, head: ours } = made;
    const { opened } = await made.open([made.crissCross()]);
    expect(opened).toMatchObject({ ok: true, value: { severalBases: true } });
    expect([main, ours]).toContain(opened.ok && opened.value.base);
    const simple = await made.open([made.facts()]);
    expect(simple.opened).not.toHaveProperty('value.severalBases');
  });
});
