// filid:contract AC-graph-actions-named-remotes
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

/** How settings name what a remote has. */
interface Naming {
  readonly remote: string;
  readonly fetch: string;
  /** The whole name on the remote and the one here. */
  readonly there: string;
  readonly ref: string;
}
const USUAL: Naming = {
  ...{ remote: 'origin', fetch: '+refs/heads/*:refs/remotes/origin/*' },
  ...{ there: 'refs/heads/topic', ref: 'refs/remotes/origin/topic' },
};
const NAMINGS: readonly [string, Naming][] = [
  ['as usual', USUAL],
  [
    'from one folder of branches',
    {
      ...{
        remote: 'origin',
        fetch: '+refs/heads/team/*:refs/remotes/origin/*',
      },
      ...{ there: 'refs/heads/team/topic', ref: 'refs/remotes/origin/topic' },
    },
  ],
  [
    'into a folder that no remote is named after',
    {
      ...{ remote: 'origin', fetch: '+refs/heads/*:refs/remotes/mirror/*' },
      ...{ there: 'refs/heads/topic', ref: 'refs/remotes/mirror/topic' },
    },
  ],
  [
    'beside a remote whose name begins alike',
    {
      ...{ remote: 'a', fetch: '+refs/heads/*:refs/remotes/a/*' },
      ...{ there: 'refs/heads/b/topic', ref: 'refs/remotes/a/b/topic' },
    },
  ],
];
const NO_FOLDER: Naming = {
  ...{ remote: 'origin', fetch: '+refs/heads/*:refs/remotes/*' },
  ...{ there: 'refs/heads/topic', ref: 'refs/remotes/topic' },
};
const PULL_REQUEST: Naming = {
  ...{ remote: 'origin', fetch: '+refs/pull/*/head:refs/remotes/origin/pr/*' },
  ...{ there: 'refs/pull/5/head', ref: 'refs/remotes/origin/pr/5' },
};

describe('a remote whose branches have other names here', () => {
  let mine: TestRepository;
  let server: TestRepository;
  let theirs: string;
  beforeEach(() => {
    mine = TestRepository.create();
    mine.write('a.txt', '1');
    mine.commit('One');
  });
  afterEach(() => mine.dispose());

  /** Has a local branch of the same name as there follow one that is a commit further, and gives its name. */
  const follow = ({ fetch, remote, there }: Naming) => {
    const branch = there.replace('refs/heads/', '').replaceAll(/^refs\//g, '');
    mine.run(['clone', '-q', '--bare', '.', mine.sibling('server.git')]);
    server = mine.adopt('server.git');
    mine.run(['config', `remote.${remote}.url`, server.root]);
    mine.run(['config', `remote.${remote}.fetch`, fetch]);
    if (remote === 'a') {
      mine.run(['clone', '-q', '--bare', '.', mine.sibling('b.git')]);
      mine.run(['config', 'remote.a/b.url', mine.sibling('b.git')]);
    }
    const tree = 'HEAD^{tree}';
    theirs = mine.text(['commit-tree', '-p', 'HEAD', '-m', 'Two', tree]);
    mine.run(['push', '-q', server.root, `${theirs}:${there}`]);
    mine.run(['fetch', '-q', remote]);
    mine.run(['checkout', '-q', '-b', branch]);
    mine.run(['config', `branch.${branch}.remote`, remote]);
    mine.run(['config', `branch.${branch}.merge`, there]);
    return branch;
  };
  const refsOf = (from: TestRepository) =>
    Object.fromEntries(
      from
        .text(['for-each-ref', '--format=%(refname) %(objectname)'])
        .split('\n')
        .map((line) => line.split(' ')),
    );
  const goOn = () => {
    mine.write('b.txt', 'mine');
    return mine.commit('Mine');
  };

  it.each([...NAMINGS, ['of a pull request', PULL_REQUEST] as const])(
    'is pulled from as git does, with the title of git: %s',
    async (_, naming) => {
      const branch = follow(naming);
      goOn();
      const copy = mine.sibling('copy');
      mine.run(['clone', '-q', '--no-hardlinks', '.', copy]);
      const twin = mine.adopt('copy');
      twin.run(['config', '--unset-all', 'remote.origin.fetch']);
      twin.run(['config', `remote.${naming.remote}.url`, server.root]);
      twin.run(['config', `remote.${naming.remote}.fetch`, naming.fetch]);
      twin.run(['config', `branch.${branch}.remote`, naming.remote]);
      twin.run(['config', `branch.${branch}.merge`, naming.there]);
      twin.run(['pull', '-q', '--no-rebase', '--no-edit']);
      const { preview, run } = actionsFixture(mine);
      const { from } = (await preview('pull', {})).facts;
      expect(from).toEqual({
        ...{ remote: naming.remote, ref: naming.ref, commit: theirs },
        remoteRef: naming.there,
        name: naming.there.replace('refs/heads/', ''),
      });
      expect(await run('pull', {}, { way: 'merge' })).toMatchObject({
        kind: 'done',
      });
      const [ours, gits] = [mine, twin].map((one) =>
        one.text(['log', '-1', '--format=%s %P']),
      );
      expect(ours).toBe(gits);
    },
  );

  it.each(NAMINGS)(
    'gets a push where the question says, and no other branch: %s',
    async (_, naming) => {
      const branch = follow(naming);
      mine.run(['reset', '-q', '--hard', theirs]);
      const head = goOn();
      const before = refsOf(server);
      const { actions, preview } = actionsFixture(mine);
      const asked = await preview('push-branch', { branch });
      expect(asked.facts).toMatchObject({
        ...{ ahead: 1, behind: 0, followsIt: true },
        to: { remote: naming.remote, name: branch, commit: theirs },
      });
      const { to } = asked.facts;
      expect(await actions.run(asked, {}).answer).toMatchObject({
        kind: 'done',
        done: { stillThere: naming.ref },
      });
      const told = `refs/heads/${to.name}`;
      expect(told).toBe(naming.there);
      expect(refsOf(server)).toEqual({ ...before, [told]: head });
    },
  );

  it.each(NAMINGS)(
    'is written over where it was known, and only while it is there: %s',
    async (_, naming) => {
      const branch = follow(naming);
      const head = goOn();
      const before = refsOf(server);
      const { preview, run } = actionsFixture(mine);
      const { facts } = await preview('push-branch', { branch });
      expect(facts).toMatchObject({ ahead: 1, behind: 1 });
      server.run(['update-ref', naming.there, 'refs/heads/main']);
      const lease = { force: 'lease' } as const;
      expect(await run('push-branch', { branch }, lease)).toMatchObject({
        text: expect.stringContaining('stale info'),
      });
      server.run(['update-ref', naming.there, theirs]);
      expect(await run('push-branch', { branch }, lease)).toMatchObject({
        done: { pushed: [{ ref: naming.there, before: theirs }] },
      });
      expect(refsOf(server)).toEqual({ ...before, [naming.there]: head });
    },
  );

  it.each(NAMINGS)(
    'gets a new branch by its own name, which is taken for no other one: %s',
    async (_, naming) => {
      follow(naming);
      const { remote } = naming;
      const before = refsOf(server);
      // Here that is the name of `team/topic` in the second one.
      const branch = naming.there.includes('/team/') ? 'topic' : 'fresh';
      mine.run(['branch', branch]);
      // Another remote has one of that name.
      mine.run(['update-ref', `refs/remotes/other/${branch}`, theirs]);
      const { preview, run } = actionsFixture(mine);
      const input = { branch, remote };
      const { facts } = await preview('push-branch', input);
      expect(facts).toMatchObject({
        ...{ ahead: 0, behind: 0 },
        followsIt: false,
      });
      expect(facts.to).toEqual({ remote, name: branch });
      expect(await run('push-branch', input)).toMatchObject({ kind: 'done' });
      expect(refsOf(server)).toEqual({
        ...{ ...before, [`refs/heads/${branch}`]: mine.head() },
      });
    },
  );

  it.each([...NAMINGS, ['into no folder', NO_FOLDER] as const])(
    'loses the branch that a name here stands for, alone or with the local one: %s',
    async (_, naming) => {
      const branch = follow(naming);
      const { [naming.there]: gone, ...left } = refsOf(server);
      expect(gone).toBe(theirs);
      const { preview, run } = actionsFixture(mine);
      const input = { remoteBranch: naming.ref };
      expect(
        (await preview('delete-remote-branch', input)).facts,
      ).toMatchObject({ remote: naming.remote, name: branch, commit: theirs });
      const alone = await run('delete-remote-branch', input);
      expect(alone).toMatchObject({ kind: 'done', done: { removed: theirs } });
      expect(alone).not.toHaveProperty('done.wasGoneOnRemote');
      expect(refsOf(server)).toEqual(left);
      expect(refsOf(mine)).not.toHaveProperty([naming.ref]);

      server.run(['update-ref', naming.there, theirs]);
      mine.run(['fetch', '-q', naming.remote]);
      const other = `refs/remotes/${naming.remote}/other`;
      mine.run(['update-ref', other, 'main']);
      mine.run(['symbolic-ref', `refs/remotes/${naming.remote}/HEAD`, other]);
      mine.run(['checkout', '-q', 'main']);
      const along = { alsoOnRemote: true, force: true };
      expect(await run('delete-branch', { branch }, along)).toMatchObject({
        ...{ kind: 'done', done: { removedOnRemote: theirs } },
      });
      expect(refsOf(server)).toEqual(left);
    },
  );

  it.each(NAMINGS)(
    'keeps the branch that went on there since the last fetch: %s',
    async (_, naming) => {
      const branch = follow(naming);
      const { remote, there } = naming;
      const other = `refs/remotes/${remote}/other`;
      mine.run(['update-ref', other, 'main']);
      mine.run(['symbolic-ref', `refs/remotes/${remote}/HEAD`, other]);
      mine.run(['checkout', '-q', 'main']);
      server.run(['update-ref', there, 'refs/heads/main']);
      const [before, kept] = [refsOf(server), theirs];
      const { run } = actionsFixture(mine);
      const moved = {
        ...{ kind: 'failed', remoteMoved: true },
        text: expect.stringContaining('stale info'),
      };
      const input = { remoteBranch: naming.ref };
      expect(await run('delete-remote-branch', input)).toMatchObject(moved);
      const along = { alsoOnRemote: true, force: true };
      expect(await run('delete-branch', { branch }, along)).toMatchObject({
        ...{ ...moved, finished: ['local', 'check'] },
      });
      expect(refsOf(server)).toEqual(before);
      expect(refsOf(mine)).toMatchObject({ [naming.ref]: kept });
    },
  );

  it('is known to the push of each branch when two remotes are kept in one folder', async () => {
    const naming = { ...USUAL, fetch: '+refs/heads/*:refs/remotes/all/*' };
    const branch = follow({ ...naming, ref: 'refs/remotes/all/topic' });
    mine.run(['config', 'remote.second.url', server.root]);
    mine.run(['config', 'remote.second.fetch', naming.fetch]);
    mine.run(['branch', 'z-last']);
    mine.run(['config', 'branch.z-last.remote', 'second']);
    mine.run(['config', 'branch.z-last.merge', naming.there]);
    const { preview } = actionsFixture(mine);
    const toOf = async (name: string) =>
      (await preview('push-branch', { branch: name })).facts.to;
    const known = { name: branch, commit: theirs };
    expect([await toOf(branch), await toOf('z-last')]).toMatchObject([
      { ...known, remote: 'origin' },
      { ...known, remote: 'second' },
    ]);
  });

  it('gets no push where a pull request is, and loses none by its name here', async () => {
    const branch = follow(PULL_REQUEST);
    const head = goOn();
    const before = refsOf(server);
    const { preview, refusal, run } = actionsFixture(mine);
    const { facts } = await preview('push-branch', { branch });
    expect(facts).toMatchObject({ followsIt: false });
    expect(facts.to).toEqual({ remote: 'origin', name: branch });
    await run('push-branch', { branch });
    const made = { [`refs/heads/${branch}`]: head };
    expect(refsOf(server)).toEqual({ ...before, ...made });
    const remoteBranch = PULL_REQUEST.ref;
    expect(await refusal('delete-remote-branch', { remoteBranch })).toBe(
      'remote-stays',
    );
  });

  it.each(NAMINGS)(
    'keeps the name of a branch that is renamed here: %s',
    async (_, naming) => {
      const branch = follow(naming);
      const { preview } = actionsFixture(mine);
      const input = { branch, name: 'other' };
      const { facts } = await preview('rename-branch', input);
      const { remote } = naming;
      expect(facts.upstream).toMatchObject({ remote, name: branch });
    },
  );
});
