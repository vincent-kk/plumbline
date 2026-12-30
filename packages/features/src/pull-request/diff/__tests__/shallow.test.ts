// filid:contract AC-pr-diff-shallow
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import type { GitRunner } from '@plumbline/tools/git';
import { pullFixture } from './helpers/pullFixture';

describe('the base in a cut history', () => {
  let made: ReturnType<typeof pullFixture>;
  beforeEach(() => (made = pullFixture()));
  afterEach(() => made.dispose());

  it('has no base when the cut hides the newest common commit', async () => {
    const { server, start } = made;
    server.run(['checkout', '-q', '-b', 'line', start]);
    server.write('a.txt', '1\nmain\n3\n');
    const common = server.commit('Common');
    server.write('b.txt', 'x\n');
    server.commit('Tip');
    const url = `file://${server.root}`;
    server.run([
      ...['clone', '-q', '--depth=1', '--branch=line', url],
      server.sibling('shallow'),
    ]);
    server.run(['checkout', '-q', '-b', 'side', start]);
    server.write('c.txt', 'x\n');
    server.commit('Side');
    server.run(['checkout', '-q', 'line']);
    server.run(['merge', '-q', '--no-ff', '--no-edit', 'side']);
    const base = { name: 'line', commit: server.head() };
    server.run(['checkout', '-q', '-b', 'pull', common]);
    server.write('a.txt', '1\npull\n3\n');
    const facts = made.facts({
      base,
      head: server.commit('Pull'),
      ...{ files: 1, additions: 1, deletions: 1 },
    });
    expect((await made.open([facts])).opened).toMatchObject({
      ok: true,
      value: { base: common },
    });
    made.pull.wt.root = server.sibling('shallow');
    expect((await made.open([facts])).opened).toMatchObject({
      ok: false,
      error: { kind: 'base-not-found', isShallow: true },
    });
  });

  it('has no base when the cut hides every common commit', async () => {
    const { server, main } = made;
    const url = `file://${server.root}`;
    server.run(['clone', '-q', '--depth=1', url, server.sibling('shallow')]);
    const root = server.sibling('shallow');
    made.pull.wt.root = root;
    expect(server.adopt('shallow').head()).toBe(main);
    expect((await made.open([made.facts()])).opened).toMatchObject({
      ok: false,
      error: { kind: 'base-not-found', isShallow: true },
    });
  });

  it('has its base in a full clone, also with a second beginning of the history', async () => {
    const { server, start } = made;
    server.run(['checkout', '-q', '--orphan', 'other']);
    server.write('other.txt', 'x\n');
    server.run(['rm', '-q', '--cached', 'foreign.txt', 'a.txt']);
    server.run(['add', 'other.txt']);
    server.run(['commit', '-q', '-m', 'Other']);
    server.run(['checkout', '-q', '-f', 'work']);
    const join = ['--no-edit', '--allow-unrelated-histories', 'other'];
    server.run(['merge', '-q', ...join]);
    const facts = made.facts({ head: server.head() });
    expect((await made.open([facts])).opened).toMatchObject({
      ok: true,
      value: { base: start },
    });
  });

  it('is not an older one when the cut is on the side of the head', async () => {
    const { server, clone, start, main } = made;
    server.run(['checkout', '-q', '-b', 'side', start]);
    server.write('side.txt', 'x\n');
    server.commit('Side');
    server.run(['checkout', '-q', '-b', 'topic', 'main']);
    server.write('topic.txt', 'x\n');
    const cut = server.commit('Topic');
    server.run(['merge', '-q', '--no-ff', '--no-edit', 'side']);
    const facts = made.facts({ head: server.head(), files: 2, additions: 2 });
    expect((await made.open([facts])).opened).toMatchObject({
      ok: true,
      value: { base: main },
    });
    // As a clone looks that was made shallow at this commit.
    fs.writeFileSync(path.join(clone.root, '.git/shallow'), `${cut}\n`);
    expect((await made.open([facts])).opened).toMatchObject({
      ok: false,
      error: { kind: 'base-not-found', isShallow: true },
    });
  });

  it('is found in a shallow clone whose cut lies behind it', async () => {
    const { server, start } = made;
    server.run(['checkout', '-q', '-b', 'line', start]);
    for (const name of ['1', '2', '3']) {
      server.write(name, 'x\n');
      server.commit(name);
    }
    const common = server.head();
    const url = `file://${server.root}`;
    server.run([
      ...['clone', '-q', '--depth=2', '--branch=line', url],
      server.sibling('shallow'),
    ]);
    made.pull.wt.root = server.sibling('shallow');
    server.write('4', 'x\n');
    const head = server.commit('4');
    const facts = made.facts({ base: { name: 'line', commit: common }, head });
    expect((await made.open([facts])).opened).toMatchObject({
      ok: true,
      value: { base: common },
    });
  });

  it('is not said to be missing when git itself failed', async () => {
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) =>
        args[0] === 'merge-base'
          ? { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }
          : inner.run(wt, args, options),
    };
    expect((await made.open([made.facts()], runner)).opened).toMatchObject({
      ok: false,
      error: { kind: 'git', reason: 'killed' },
    });
  });

  it('is found when both of two are where the clone was cut', async () => {
    const { clone, main, head } = made;
    const facts = made.crissCross();
    await made.open([facts]);
    fs.writeFileSync(
      path.join(clone.root, '.git/shallow'),
      `${main}\n${head}\n`,
    );
    expect((await made.open([facts])).opened).toMatchObject({
      ok: true,
      value: { severalBases: true },
    });
  });
});
