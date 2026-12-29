// filid:contract AC-graph-actions-rewrite-contents
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';
import { planOf } from './helpers/planOf';

/** What a program does that signs. */
const SIGNS = 'cat >/dev/null; echo "[GNUPG:] SIG_CREATED x" >&2; echo SIGNED';

describe('a commit that is made again', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('0.txt', '0');
    repository.commit('Start');
  });
  afterEach(() => repository.dispose());
  let made = 0;
  const add = (message: string | Buffer, env: Record<string, string> = {}) => {
    made += 1;
    repository.write(`file-${made}.txt`, `${made}`);
    repository.run(['add', '-A']);
    const words = [
      'commit',
      '-q',
      '--allow-empty-message',
      '--cleanup=verbatim',
    ];
    repository.run([...words, '-F', '-'], { input: message, env });
    return repository.head();
  };
  const raw = (rev: string) =>
    repository.run(['cat-file', 'commit', rev]).stdout.toString('latin1');
  /** What a new place must not change: all but the parent, the committer and the files. */
  const own = (rev: string) =>
    raw(rev)
      .split('\n')
      .filter((line) => !/^(?:tree|parent|committer) /.test(line))
      .join('\n');

  it.each<[string, string | Buffer, Record<string, string>, string?]>([
    ['another author and time', 'One\n', authorOf('Ann', '1000000000 +0545')],
    ['Korean', '한글 제목\n\n본문\n', authorOf('홍길동', '1600000000 -0330')],
    ['no end of line, and # lines', 'One\n\n# two  \n\n\n#3', {}],
    ['no message', '', {}],
    [
      'an encoding of its own',
      Buffer.from('caf\xe9\n', 'latin1'),
      {},
      'ISO-8859-1',
    ],
  ])('keeps %s', async (_, message, env, encoding) => {
    if (encoding !== undefined) {
      repository.run(['config', 'i18n.commitEncoding', encoding]);
    }
    const first = add(message, env);
    repository.run(['config', '--unset', 'i18n.commitEncoding'], {
      ...{ allowFail: true },
    });
    const second = add('Two\n');
    const wanted = own(first);
    const { run } = actionsFixture(repository);
    const answer = await run('rewrite', { plan: planOf([second], [first]) });
    expect(answer).toMatchObject({ kind: 'done' });
    expect(repository.head()).not.toBe(first);
    expect(own('HEAD')).toBe(wanted);
  });

  /** Has git sign with a program that runs these words. */
  const signWith = (words: string) => {
    const signer = repository.sibling('signer');
    fs.writeFileSync(signer, `#!/bin/sh\n${words}\n`, { mode: 0o755 });
    repository.run(['config', 'gpg.program', signer]);
    repository.run(['config', 'commit.gpgSign', 'true']);
  };

  /** A time that git reads and never writes. */
  const NO_TIME = 'Ann <a@x> 99999999999999999999 +0000';

  it.each([
    ['', () => [NO_TIME]],
    [
      ', also when the user signs',
      () => {
        signWith(SIGNS);
        return [];
      },
    ],
  ])('is refused when git would write another author%s', async (_, prepare) => {
    const more = prepare();
    const tree = repository.text(['rev-parse', 'HEAD^{tree}']);
    const parent = repository.head();
    for (const author of [
      'Ann  <b> <a@x> 1600000000 +0000',
      'Ann <a@x> 1600000000 -0000',
      ' <a@x> 1600000000 +0000',
      ',; <a@x> 1600000000 +0000',
      'Ann <a@x> -5 +0000',
      ...more,
    ]) {
      repository.run(['reset', '-q', '--hard', parent]);
      const text = `tree ${tree}\nparent ${parent}\nauthor ${author}\ncommitter C <c@x> 1600000000 +0000\n\nOdd\n`;
      const words = [
        'hash-object',
        '-t',
        'commit',
        '-w',
        '--stdin',
        '--literally',
      ];
      const odd = repository.text(words, { input: text });
      repository.run(['reset', '-q', '--hard', odd]);
      const next = add('Next\n');
      const { run } = actionsFixture(repository);
      const plan = planOf([next], [odd]);
      expect(await run('rewrite', { plan }), author).toMatchObject({
        ...{ kind: 'refused', reason: 'author-not-kept' },
      });
      expect(repository.head()).toBe(next);
    }
  });

  it('is of the oldest author when several are joined, and names the others', async () => {
    const ids = [
      add('One\n\nWhy.\n', authorOf('Ann', '1500000000 +0900', 'ann@x')),
      add('Two\n', authorOf('Bo', '1600000000 +0000', 'bo@x')),
      add('Three\n', authorOf('ann again', '1600000001 +0000', 'ANN@x')),
      add('Four\n', authorOf('Bo', '1600000002 +0000', 'bo@x')),
      add('Five\n', authorOf('조', '1600000003 +0000', 'cho@x')),
    ];
    const { run, preview } = actionsFixture(repository);
    const input = { plan: planOf(ids) };
    const names = 'Co-authored-by: Bo <bo@x>\nCo-authored-by: 조 <cho@x>\n';
    const { facts } = await preview('rewrite', input);
    expect(facts.messages).toEqual([
      ...[`One\n\nWhy.\n\nTwo\n\nThree\n\nFour\n\nFive\n\n${names}`],
    ]);
    const message =
      'Joined\n\nReviewed-by: Dee <d@x>\nCo-authored-by: B <BO@x>';
    await run('rewrite', { plan: { groups: [{ commits: ids, message }] } });
    const format = ['log', '-1', '--format=%an %ae %at %ai%n%B'];
    expect(repository.text(format)).toBe(
      `Ann ann@x 1500000000 2017-07-14 11:40:00 +0900\n${message}\nCo-authored-by: 조 <cho@x>`,
    );
  });

  it('is dropped when it became empty, and kept when it always was', async () => {
    repository.write('a.txt', '1');
    const one = repository.commit('One');
    repository.run(['commit', '-q', '--allow-empty', '-m', 'Empty']);
    const empty = repository.head();
    repository.write('a.txt', '2');
    const two = repository.commit('Two');
    repository.write('b.txt', '1');
    const three = repository.commit('Three');
    const { run } = actionsFixture(repository);
    const plan = planOf([one, two], [three], [empty]);
    expect(await run('rewrite', { plan })).toMatchObject({
      done: { dropped: [] },
    });
    const log = ['log', '--reverse', '--format=%s'];
    expect(repository.text(log)).toBe('Start\nOne\nThree\nEmpty');
  });

  it('is kept without a change when several were joined that take each other back', async () => {
    repository.write('a.txt', '1');
    const one = repository.commit('One');
    repository.run(['rm', '-q', 'a.txt']);
    const back = repository.commit('Back');
    const three = add('Three\n');
    const { run } = actionsFixture(repository);
    await run('rewrite', { plan: planOf([one, back], [three]) });
    const log = ['log', '--reverse', '--format=%B'];
    expect(repository.text(log)).toBe('Start\n\nOne\n\nBack\n\nThree');
  });

  it('is signed when the user signs, and is not made when that fails', async () => {
    signWith(SIGNS);
    const [first, second] = [add('One\n'), add('Two\n')];
    const { run, preview } = actionsFixture(repository);
    await run('rewrite', { plan: planOf([second], [first]) });
    expect(raw('HEAD')).toContain('SIGNED');
    const [last, before] = [
      repository.head(),
      repository.text(['rev-parse', 'HEAD~1']),
    ];
    const input = { plan: planOf([last], [before]) };
    signWith('exit 1');
    expect(await run('rewrite', input)).toMatchObject({
      ...{ kind: 'refused', reason: 'cannot-sign' },
    });
    expect(repository.head()).toBe(last);
    repository.run(['config', 'commit.gpgSign', 'false']);
    expect((await preview('rewrite', input)).facts).toMatchObject({
      ...{ isSigned: false, losingSignature: [before, last] },
    });
  });
});

/** The variables that make git write an author. */
function authorOf(name: string, date: string, mail = 'a@example.invalid') {
  return {
    ...{ GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: mail },
    GIT_AUTHOR_DATE: date,
  };
}
