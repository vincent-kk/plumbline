// filid:contract AC-graph-data-texts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countingRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readGraphTexts } from '../lib/texts/readGraphTexts';

describe('the texts of many commits', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const read = async (commits: readonly string[], signal?: AbortSignal) => {
    const { calls, runner } = countingRunner();
    const wt = repository.worktree();
    const texts: (readonly [number, string, string, number])[] = [];
    const { ok } = await readGraphTexts(
      ...([runner, wt, commits] as const),
      ({ author, authorTime, title }, at) =>
        texts.push([at, title, author, authorTime]),
      signal,
    );
    return { ok, texts, calls: calls.length };
  };

  it('come in the order in which they are asked for', async () => {
    const titles = ['First\nline two\n\nBody', '', '한글 title', 'Last'];
    const commits = titles.map((title) => {
      const args = ['commit', '-q', '--allow-empty', '--allow-empty-message'];
      repository.run([...args, '-m', title]);
      return repository.head();
    });
    const mail = repository.text(['log', '-1', '--format=%ae']);
    const mapping = `Mapped Name <mapped@example.invalid> <${mail}>`;
    repository.write('.mailmap', mapping);
    const [one = '', none = '', korean = '', last = ''] = commits;
    const times = [korean, one, last, none].map((commit) =>
      Number(repository.text(['show', '-s', '--format=%at', commit])),
    );
    const { calls, ok, texts } = await read([korean, one, last, none]);
    expect(ok).toBe(true);
    expect(texts).toEqual(
      ['한글 title', 'First line two', 'Last', ''].map((title, at) => [
        ...[at, title, 'Mapped Name', times[at]],
      ]),
    );
    expect(calls).toBe(1);
  });

  it('are none without a commit, and none after an end or for one that is gone', async () => {
    expect(await read([])).toEqual({ ok: true, texts: [], calls: 0 });
    repository.write('a', '1');
    const one = repository.commit('One');
    const gone = 'a'.repeat(40);
    expect(await read([one, gone])).toMatchObject({ ok: false, texts: [] });
    expect(await read([one], AbortSignal.abort())).toMatchObject({
      ...{ ok: false, texts: [] },
    });
  });
});
