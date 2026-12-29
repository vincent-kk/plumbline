// filid:contract AC-blame-line-ends
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { isSavedAsHead } from '../lib/engine/isSavedAsHead';
import { bytes, countedEngine } from './helpers/blameFixture';

const NAME = 'f.txt';
const LINES = ['one', 'two', 'three', 'four'];
const NO_COMMIT = '0'.repeat(40);
const onDisk = (lines: readonly string[]) => `${lines.join('\r\n')}\r\n`;

/** The ways in which git writes a file with other line ends than it keeps. */
const WAYS: Readonly<Record<string, (repository: TestRepository) => void>> = {
  'the setting that Git for Windows proposes': (repository) =>
    repository.run(['config', 'core.autocrlf', 'true']),
  'an attribute of the repository': (repository) =>
    repository.write('.gitattributes', '*.txt text eol=crlf\n'),
};

describe('a file whose lines end otherwise on the disk than in git', () => {
  let repository: TestRepository;
  afterEach(() => repository.dispose());

  /** Has git write the file, as a clone does. */
  const setUp = (way: string) => {
    repository = TestRepository.create();
    WAYS[way]?.(repository);
    repository.write(NAME, `${LINES.join('\n')}\n`);
    const commit = repository.commit('Seed');
    const file = path.join(repository.root, NAME);
    fs.rmSync(file);
    repository.run(['checkout', '-q', '--', NAME]);
    expect(fs.readFileSync(file, 'utf8')).toBe(onDisk(LINES));
    const isSaved = () =>
      isSavedAsHead(testRunner(), repository.worktree(), bytes(NAME), commit);
    return { commit, isSaved };
  };

  it.each(Object.keys(WAYS))(
    'is that of the commit until a line of it changes, by %s',
    async (way) => {
      const { isSaved } = setUp(way);
      expect(await isSaved()).toEqual({ ok: true, value: true });
      // An editor saves it as it was: only its time is another one.
      repository.write(NAME, onDisk(LINES));
      expect(await isSaved()).toEqual({ ok: true, value: true });
      repository.write(NAME, onDisk(['one', '2', 'three', 'four']));
      expect(await isSaved()).toEqual({ ok: true, value: false });
    },
  );

  it.each(Object.keys(WAYS))(
    'has no commit for the line alone that was edited, by %s',
    async (way) => {
      const { commit } = setUp(way);
      const text = onDisk(['one', 'new', 'two', 'three', 'four']);
      const answer = await countedEngine().engine.blameContents(
        ...([repository.worktree(), bytes(NAME), Buffer.from(text)] as const),
      );
      const groups = answer.ok ? answer.value.blame.groups : [];
      expect(
        groups.flatMap((one) => Array<string>(one.count).fill(one.commit)),
      ).toEqual([commit, NO_COMMIT, commit, commit, commit]);
    },
  );
});
