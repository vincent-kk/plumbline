// filid:contract AC-cli-trace
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { programSetup } from './helpers/programSetup';

/** What colors a terminal, and what turns the direction of writing. */
const [ESCAPE, TURN] = [0x1b, 0x202e].map((code) => String.fromCodePoint(code));

describe('trace', () => {
  let program: Awaited<ReturnType<typeof programSetup>>;
  afterEach(() => program.dispose());
  /** Three commits, of which the first and the last came by one pull request. */
  const write = () => {
    const { numbers, push, repository } = program;
    const ids = [
      ['a', 'b', 'c'],
      ['a', 'B', 'c'],
      ['a', 'B', 'c', 'd'],
    ].map((lines, at) => {
      repository.write('file.txt', `${lines.join('\n')}\n`);
      return repository.commit(`Change ${at}`);
    });
    push();
    numbers.set(ids[0]!, [7]).set(ids[1]!, [8]).set(ids[2]!, [7]);
    return ids;
  };

  describe('with a sign-in', () => {
    beforeEach(async () => {
      program = await programSetup();
    });

    it('puts the commits of one pull request together, each with its lines', async () => {
      const [first, second, last] = write();
      const { answer, code, told } = await program.run(
        ...['trace', 'file.txt', '--json'],
      );
      expect([code, told]).toEqual([0, '']);
      const pull = (number: number) => ({
        ...{ number, title: `Work ${number}`, state: 'merged' },
        url: `https://github.com/o/r/pull/${number}`,
      });
      expect(JSON.parse(answer)).toMatchObject({
        ...{ file: 'file.txt', lines: { from: 1, to: 4 }, uncommitted: [] },
        groups: [
          {
            ...{ certainty: 'confirmed', pull: pull(7) },
            commits: [
              {
                ...{ id: first, title: 'Change 0', author: expect.any(String) },
                date: expect.stringMatching(/^2026-01-01T/),
                lines: [
                  { from: 1, to: 1 },
                  { from: 3, to: 3 },
                ],
              },
              { id: last, lines: [{ from: 4, to: 4 }] },
            ],
          },
          { pull: pull(8), commits: [{ id: second }] },
        ],
      });
    });

    it('asks GitHub once, and nothing any more the next time', async () => {
      write();
      const one = await program.run('trace', 'file.txt');
      const asked = program.requests();
      expect(asked).toBe(1);
      const starts = program.ghStarts();
      expect(await program.run('trace', 'file.txt')).toEqual(one);
      expect(await program.run('trace', 'file.txt', '--offline')).toEqual(one);
      expect([program.requests(), program.ghStarts()]).toEqual([asked, starts]);
    });

    it('looks up the asked lines alone, and tells what is not committed', async () => {
      write();
      program.repository.write('file.txt', 'a\nB\nnew\nmore\nc\nd\n');
      const { answer } = await program.run('trace', 'file.txt:2-4');
      expect(answer).toContain('file.txt:2-4\n#8 Work 8 (merged)');
      expect(answer).toContain('not committed yet  [3-4]');
      expect(answer).not.toContain('Work 7');
    });

    it('loses what a title could steer a terminal with', async () => {
      program.repository.write('file.txt', 'a\n');
      program.repository.commit(`Red ${ESCAPE}[31m and ${TURN}back`);
      const { answer } = await program.run('trace', 'file.txt');
      expect(answer).toContain('Red [31m and back');
    });

    it('answers in a partial clone where nothing is missing, and says how to get what is', async () => {
      write();
      const { repository } = program;
      // git goes past this commit only with the options of the engine.
      repository.write('file.txt', '  a\n  B\n  c\n  d\n');
      repository.commit('Indent');
      repository.write('file.txt', '  a\n  B\n  c!\n  d\n');
      const other = repository.commit('Call');
      repository.write('.git-blame-ignore-revs', `${other}\n`);
      repository.commit('Ignore');
      const { root } = program.partialClone();
      const first = await program.runIn(root, ['trace', 'file.txt']);
      expect([first.code, first.answer]).toEqual([1, '']);
      // What the program says is run as it stands, by a git that may fetch.
      const [blame = '', more = ''] = [
        ...first.told.matchAll(/`(?:git )?([^`]+)`/g),
      ].map(([, words]) => words);
      const words = `${blame} ${more} file.txt`.split(' ');
      expect(words[0]).toBe('blame');
      repository.run(words, { cwd: root });
      const second = await program.runIn(root, ['trace', 'file.txt']);
      expect(second.code).toBe(0);
      expect(second.answer).toContain('Change 2');
    });

    it('does not know the lines that are older than a shallow clone, and asks nothing about them', async () => {
      const [, , last] = write();
      const { root } = program.shallowClone();
      const words = ['trace', 'file.txt'];
      const { answer, code, told } = await program.runIn(root, [
        ...[...words, '--json'],
      ]);
      expect(code).toBe(0);
      expect(JSON.parse(answer).groups).toEqual([
        {
          ...{ certainty: 'unknown', why: 'history-cut' },
          commits: [
            expect.objectContaining({ id: last, lines: [{ from: 1, to: 4 }] }),
          ],
        },
      ]);
      expect(told).toContain('git fetch --unshallow');
      expect([program.requests(), program.ghStarts()]).toEqual([0, 0]);
      const text = (await program.runIn(root, words)).answer;
      expect(text).toContain('pull request unknown: the history of this clone');
    });

    it('knows the lines that are newer than the end of a shallow clone', async () => {
      write();
      const clone = program.shallowClone();
      clone.write('file.txt', 'a\nB\nc\nd\ne\n');
      const newer = clone.commit('Newer');
      clone.run(['update-ref', 'refs/remotes/origin/main', 'HEAD']);
      program.numbers.set(newer, [9]);
      const words = ['trace', 'file.txt:5', '--json'];
      const { answer, told } = await program.runIn(clone.root, words);
      expect(JSON.parse(answer).groups).toMatchObject([
        { certainty: 'confirmed', pull: { number: 9 } },
      ]);
      expect(told).toBe('');
    });

    it('leaves an entry in the cache, also of a file with an ignore file', async () => {
      const [first] = write();
      const { repository } = program;
      repository.run(['config', '--unset', 'remote.origin.url']);
      repository.write('.git-blame-ignore-revs', `${first}\n`);
      repository.commit('Ignore');
      expect((await program.run('trace', 'file.txt')).code).toBe(0);
      expect(await program.entries()).toBe(1);
    });

    it.each([
      ['a file that is not there', 'none.txt', /no history of this file/],
      ['a line behind the end', 'file.txt:9', /file\.txt has 4 lines/],
      [
        'a file in a folder that is not there',
        'no/such.txt:1',
        /^There is no folder no\.$/,
      ],
      [
        'a file below another file',
        'file.txt/a',
        /^There is no folder file\.txt\.$/,
      ],
      ['a folder', 'folder', /^folder is a folder; trace takes a file\.$/],
      ['the folder it runs in', '.', /^\. is a folder; trace takes a file\.$/],
      [
        'a file outside of every repository',
        '../a.txt',
        /in no git repository/,
      ],
    ])('ends with a reason for %s', async (_, place, reason) => {
      program.repository.write('folder/a.txt', 'a\n');
      write();
      const { answer, code, told } = await program.run('trace', place);
      expect([code, answer]).toEqual([1, '']);
      expect(told).toMatch(reason);
    });
  });

  it('says what to do when the sign-in may not see the repository', async () => {
    program = await programSetup({ isRefused: true });
    write();
    const { answer, code, told } = await program.run('trace', 'file.txt');
    expect(code).toBe(0);
    expect(answer).toContain(
      'GitHub needs a sign-in that may see the repository',
    );
    expect(told).toContain('its account may not see the repository');
    expect(program.requests()).toBeGreaterThan(0);
  });

  describe('without a sign-in', () => {
    beforeEach(async () => {
      program = await programSetup({ isSignedIn: false });
    });

    it('answers with what the local history tells, and says how to sign in', async () => {
      const { push, repository } = program;
      repository.write('file.txt', 'a\n');
      repository.commit('Work (#12)');
      repository.write('file.txt', 'a\nb\n');
      repository.commit('More');
      push();
      const { answer, code, told } = await program.run('trace', 'file.txt');
      expect(code).toBe(0);
      expect(answer).toContain(
        '#12 https://github.com/o/r/pull/12 [from the local history: GitHub needs a sign-in that',
      );
      expect(answer).toContain('pull request unknown: GitHub needs a sign-in');
      expect(told).toContain('gh auth login');
      expect(program.requests()).toBe(0);
    });

    it('starts no gh and says nothing of a sign-in when it is offline', async () => {
      write();
      const { answer, told } = await program.run(
        ...['trace', 'file.txt', '--offline'],
      );
      expect(answer).toContain('pull request unknown: GitHub was not asked');
      expect(told).toBe('');
      expect([program.ghStarts(), program.requests()]).toEqual([0, 0]);
    });
  });
});
