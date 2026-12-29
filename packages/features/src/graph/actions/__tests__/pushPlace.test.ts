// filid:contract AC-graph-actions-push-place
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

type Settings = readonly (readonly [string, string])[];
const HEADS = 'refs/heads/*';

/**
 * What the user can have set, and whether a push of `topic` goes without a question then: it follows the branch of its name on
 * `origin`. In every other case git itself goes elsewhere, refuses, or does not say where it goes.
 */
const CASES: readonly (readonly [string, Settings, boolean])[] = [
  ['nothing', [], true],
  ['simple', [['push.default', 'simple']], true],
  ['current', [['push.default', 'current']], true],
  ['upstream', [['push.default', 'upstream']], true],
  ['matching', [['push.default', 'matching']], true],
  ['no push by itself', [['push.default', 'nothing']], false],
  ['a remote for this branch', [['branch.topic.pushRemote', 'fork']], false],
  ['a remote for all', [['remote.pushDefault', 'fork']], false],
  [
    'a remote for all, and the present name',
    [
      ['remote.pushDefault', 'fork'],
      ['push.default', 'current'],
    ],
    false,
  ],
  ['the same names', [['remote.origin.push', `${HEADS}:${HEADS}`]], true],
  [
    'other names',
    [['remote.origin.push', `${HEADS}:refs/heads/review/*`]],
    false,
  ],
  ['the present one alone', [['remote.origin.push', 'HEAD']], false],
  [
    'a remote for all that is fetched into the same folder',
    [
      ['remote.pushDefault', 'fork'],
      ['remote.fork.fetch', `+${HEADS}:refs/remotes/origin/*`],
    ],
    false,
  ],
];

describe('the place that a push of the bar goes to', () => {
  let mine: TestRepository;
  beforeEach(() => {
    mine = TestRepository.create();
    mine.write('a.txt', '1');
    mine.commit('One');
    for (const remote of ['origin', 'fork']) {
      mine.run(['init', '-q', '--bare', mine.sibling(remote)]);
      mine.run(['remote', 'add', remote, mine.sibling(remote)]);
      mine.run(['push', '-q', remote, 'main', 'main:topic']);
      mine.run(['fetch', '-q', remote]);
    }
    mine.run(['checkout', '-q', '-b', 'topic', 'origin/topic']);
    mine.write('a.txt', '2');
    mine.commit('Two');
  });
  afterEach(() => mine.dispose());
  const set = (settings: Settings) =>
    settings.forEach(([name, value]) => mine.run(['config', name, value]));
  const factsOf = async (branch: string) => {
    const { preview } = actionsFixture(mine);
    return (await preview('push-branch', { branch })).facts;
  };
  /** Gives the remote and the references that git by itself would push now. */
  const byGit = () => {
    const dry = ['push', '--dry-run', '--porcelain'];
    const { stdout } = mine.run(dry, { allowFail: true });
    const lines = stdout.toString().split('\n');
    const to = lines.find((one) => one.startsWith('To ')) ?? '';
    return {
      remote: path.basename(to),
      refs: lines.map((one) => one.split('\t')[1]),
    };
  };

  it.each(CASES)(
    'is that of git with settings for %s, or it is asked about',
    async (_, settings, isGitsPlace) => {
      set(settings);
      expect(await factsOf('topic')).toMatchObject({
        ...{ isGitsPlace, followsIt: true },
        to: { remote: 'origin', name: 'topic' },
      });
      if (isGitsPlace) {
        const { refs, remote } = byGit();
        expect(remote).toBe('origin');
        expect(refs).toContain('refs/heads/topic:refs/heads/topic');
      }
    },
  );

  it.each(CASES)(
    'is asked about with settings for %s when the branch follows one of another name',
    async (_, settings) => {
      mine.run(['checkout', '-q', '-b', 'own', 'origin/main']);
      set(settings);
      expect(await factsOf('own')).toMatchObject({
        ...{ isGitsPlace: false, followsIt: true },
        to: { remote: 'origin', name: 'main' },
      });
    },
  );

  it.each<[string, () => void]>([
    ['another branch is checked out', () => mine.run(['switch', '-q', 'main'])],
    [
      'a rebase of it has stopped',
      () => {
        mine.run(['checkout', '-q', '-b', 'onto', 'main']);
        mine.write('a.txt', '3');
        mine.commit('Three');
        mine.run(['checkout', '-q', 'topic']);
        mine.run(['rebase', '-q', 'onto'], { allowFail: true });
      },
    ],
    [
      'it follows two branches',
      () =>
        mine.run([
          ...['config', '--add', 'branch.topic.merge', 'refs/heads/main'],
        ]),
    ],
    [
      'two names there are fetched into one here',
      () => {
        const [fetch, push] = ['remote.origin.fetch', 'remote.origin.push'];
        const review = 'refs/heads/review/*';
        const here = 'refs/remotes/origin/*';
        mine.run(['config', '--replace-all', fetch, `+${review}:${here}`]);
        mine.run(['config', '--add', fetch, `+${HEADS}:${here}`]);
        mine.run(['config', push, `${HEADS}:${review}`]);
      },
    ],
  ])('is asked about when %s', async (_, change) => {
    expect(await factsOf('topic')).toMatchObject({ isGitsPlace: true });
    change();
    expect(await factsOf('topic')).toMatchObject({
      ...{ isGitsPlace: false, followsIt: true },
      to: { remote: 'origin', name: 'topic' },
    });
    // git by itself does not push it either.
    expect(byGit().refs).not.toContain('refs/heads/topic:refs/heads/topic');
  });

  it('is not that of git when another remote is named than the one that the branch follows', async () => {
    const { preview } = actionsFixture(mine);
    const input = { branch: 'topic', remote: 'fork' };
    expect((await preview('push-branch', input)).facts).toMatchObject({
      ...{ isGitsPlace: false, followsIt: false },
      to: { remote: 'fork', name: 'topic' },
    });
  });

  it('is asked about while the branch follows none', async () => {
    mine.run(['remote', 'remove', 'fork']);
    mine.run(['checkout', '-q', '--no-track', '-b', 'own', 'main']);
    mine.run(['config', 'push.default', 'current']);
    expect(await factsOf('own')).toMatchObject({
      ...{ isGitsPlace: false, followsIt: false },
    });
  });
});
