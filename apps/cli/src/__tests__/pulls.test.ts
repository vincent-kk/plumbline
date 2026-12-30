// filid:contract AC-cli-pulls
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addCommits } from '@plumbline/tools/src/__tests__/helpers/addCommits';
import { branchMergedTwice } from '@plumbline/tools/src/repo/__tests__/helpers/branchMergedTwice';
import { pullAnswer } from '../lib/pulls/pullAnswer';
import { programSetup } from './helpers/programSetup';

/** What begins an order to a terminal. */
const ESCAPE = String.fromCodePoint(0x1b);

describe('pulls', () => {
  let program: Awaited<ReturnType<typeof programSetup>>;
  beforeEach(async () => {
    program = await programSetup();
  });
  afterEach(() => program.dispose());
  /** Makes so many commits, which are pushed. The first two came by one pull request. */
  const commits = (count: number) => {
    const { numbers, push, repository } = program;
    const ids = Array.from({ length: count }, (_, at) => {
      repository.write('file.txt', `${at}\n`);
      return repository.commit(`Change ${at}`);
    });
    push();
    numbers.set(ids[0]!, [7]).set(ids[1]!, [7]);
    return ids;
  };
  const read = async (...words: string[]) => {
    const { answer, code } = await program.run('pulls', ...words, '--json');
    expect(code).toBe(0);
    const { groups, isCut } = JSON.parse(answer);
    expect(isCut).toBe(false);
    return groups.map((group: { pull?: { number: number }; commits: [] }) => [
      group.pull?.number,
      group.commits.map(({ id }) => id),
    ]);
  };

  it('has the commits of a range, the newest first and without its beginning, by one request', async () => {
    const [start, one, two, three] = commits(4);
    expect(await read(`${start}..${three}`)).toEqual([
      [undefined, [three, two]],
      [7, [one]],
    ]);
    expect(program.requests()).toBe(1);
  });

  it('has each commit once, whatever it is called', async () => {
    const [one, two, three] = commits(3);
    program.repository.run(['tag', 'v1', two!]);
    expect(await read('v1', two!.slice(0, 10), 'HEAD', 'v1..')).toEqual([
      [7, [two]],
      [undefined, [three]],
    ]);
    expect(await read(one!, 'v1')).toEqual([[7, [one, two]]]);
  });

  it('tells a commit that no remote has from one without a pull request', async () => {
    commits(3);
    program.repository.write('file.txt', 'local\n');
    program.repository.commit('Mine');
    const { answer } = await program.run('pulls', 'HEAD~2..HEAD');
    const lines = answer.split('\n');
    expect(lines).toEqual([
      'pull request unknown: it is on no remote',
      expect.stringMatching(/Mine$/),
      'no pull request',
      expect.stringMatching(/Change 2$/),
    ]);
  });

  it('asks again about an open pull request until it is merged', async () => {
    const [one] = commits(1);
    const groupOf = async (...words: string[]) =>
      JSON.parse((await program.run('pulls', one!, '--json', ...words)).answer)
        .groups[0];
    program.open.add(7);
    const pull = { number: 7, state: 'open' };
    expect(await groupOf()).toMatchObject({ certainty: 'open', pull });
    expect(await groupOf('--offline')).toMatchObject({
      ...{ certainty: 'unknown', why: 'not-looked-up' },
    });
    program.open.clear();
    const merged = {
      certainty: 'confirmed',
      pull: { ...pull, state: 'merged' },
    };
    expect(await groupOf()).toMatchObject(merged);
    expect(program.requests()).toBe(2);
    expect(await groupOf('--offline')).toMatchObject(merged);
  });

  it.each([
    ['no remote', undefined, 'no-github-remote', /no remote that has it can/],
    [
      'a folder as its remote',
      '/srv/r',
      'no-github-remote',
      /no remote that has it/,
    ],
    [
      'a remote on another server',
      'https://git.example/o/r',
      'unsupported-host',
      /its remote is not on github\.com/,
    ],
  ])('says why nobody can be asked with %s', async (_, url, why, reason) => {
    commits(1);
    const { repository } = program;
    repository.run(['config', '--unset', 'remote.origin.url']);
    if (url) repository.run(['config', 'remote.origin.url', url]);
    const { answer } = await program.run('pulls', 'HEAD', '--json');
    expect(JSON.parse(answer).groups).toMatchObject([
      { certainty: 'unknown', why },
    ]);
    expect((await program.run('pulls', 'HEAD')).answer).toMatch(reason);
  });

  describe('in a shallow clone', () => {
    const readIn = async (root: string, ...words: string[]) => {
      const said = await program.runIn(root, ['pulls', ...words, '--json']);
      expect(said.code).toBe(0);
      const { groups, isShallow } = JSON.parse(said.answer);
      const ids = groups.flatMap((group: { commits: { id: string }[] }) =>
        group.commits.map(({ id }) => id),
      );
      return { ids, isShallow, told: said.told };
    };

    it('says that a range can lack commits', async () => {
      const [first, , , last] = commits(4);
      program.repository.run(['tag', 'v1', first!]);
      const { root } = program.shallowClone('v1');
      expect(await readIn(root, 'v1..HEAD')).toEqual({
        ...{ ids: [last], isShallow: true },
        told: expect.stringContaining('git fetch --unshallow'),
      });
    });

    it('says so too when only the beginning of the range is cut off', async () => {
      const [first] = commits(3);
      const { repository } = program;
      repository.run(['checkout', '-q', '-b', 'side', first!]);
      repository.write('side.txt', 'side');
      repository.commit('Side');
      repository.run(['tag', 'v1']);
      const clone = program.shallowClone('v1');
      clone.run([
        'fetch',
        '-q',
        '--depth=9',
        `file://${repository.root}`,
        'main',
      ]);
      const { isShallow } = await readIn(clone.root, 'v1..HEAD');
      expect(isShallow).toBe(true);
    });

    it('says so too when it has commits that its beginning has behind the end of both', async () => {
      const { repository } = program;
      const { base, depth, head, old } = branchMergedTwice(repository);
      const clone = program.shallowClone();
      const from = `file://${repository.root}`;
      clone.run(['fetch', '-q', `--depth=${depth}`, from, 'main']);
      const { ids, isShallow, told } = await readIn(
        ...([clone.root, `${base}..${head}`] as const),
      );
      expect(ids).toEqual(expect.arrayContaining([...old]));
      expect(isShallow).toBe(true);
      expect(told).toContain('git fetch --unshallow');
    });

    it('has no doubt about a commit that is named, nor about a range above the end', async () => {
      const [, , last] = commits(3);
      const clone = program.shallowClone();
      clone.write('file.txt', 'newer\n');
      const newer = clone.commit('Newer');
      const sure = { isShallow: false, told: '' };
      const { root } = clone;
      expect(await readIn(root, last!)).toEqual({ ids: [last], ...sure });
      expect(await readIn(root, 'HEAD~1..')).toEqual({ ids: [newer], ...sure });
    });
  });

  it('tells that git failed where there is neither an answer nor a reason', () => {
    const none = { isStored: false } as const;
    for (const trace of [undefined, none]) {
      expect(pullAnswer(trace)).toEqual({
        ...{ certainty: 'unknown', why: 'git-failed' },
      });
    }
    expect(pullAnswer({ ...none, grade: 'none' })).toEqual({
      certainty: 'none',
    });
  });

  it.each(['pulls', 'landed'])(
    'has no more commits than the limit, and says so: %s',
    async (command) => {
      const [first] = commits(1);
      addCommits(program.repository, 1001, (at) => `Many ${at}`);
      const words = [command, `${first}..main`, '--offline', '--json'];
      const { answer, told } = await program.run(...words);
      const { isCut } = JSON.parse(answer);
      expect(isCut).toBe(true);
      expect(answer.match(/"title":"Many /g)).toHaveLength(1000);
      expect(answer).toContain('"title":"Many 1000"');
      expect(told).toContain('the first 1000');
    },
  );

  it('has nothing to tell of an empty range', async () => {
    commits(1);
    expect(await program.run('pulls', 'HEAD..HEAD')).toMatchObject({
      ...{ code: 0, answer: 'no commits' },
    });
  });

  it.each([
    ['a name that nothing has', 'none', /no commit none/],
    ['a word that git takes for an option', '--all', /no commit --all/],
    ['a range that means something else', 'a...b', /Write it as a\.\.b/],
    ['a word that takes a commit away', '^HEAD', /no commit \^HEAD/],
    ['a word that could steer a terminal', `a${ESCAPE}b`, /no commit ab\./],
  ])('ends with a reason for %s', async (_, word, reason) => {
    commits(1);
    const { code, told } = await program.run('pulls', '--', word);
    expect(code).toBe(1);
    expect(told).toMatch(reason);
  });
});
