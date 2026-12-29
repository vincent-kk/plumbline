// filid:contract AC-commit-facts-you
import { describe, expect, it } from 'vitest';
import type {
  CommitInfo,
  CommitInfoReader,
} from '@plumbline/core/tools/blame-engine';
import { createYouReader } from '../lib/authors/createYouReader';
import type { LensDependencies } from '#vscode/extension/types/lensDependencies';
import { cutColumns } from '@plumbline/core/tools/safe-text';
import { cutName } from '../lib/authors/cutName';
import { nameInLine } from '../lib/authors/nameInLine';
import { ownName } from '../lib/authors/ownName';
import { withYou } from '../lib/authors/withYou';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const NOW = 1_800_000_000;
const ann: CommitInfo = {
  authorName: 'Ann',
  authorMail: 'ann@example.invalid',
  authorTime: NOW - 86_400,
  summary: 'Mine',
};
const bo: CommitInfo = {
  ...ann,
  authorName: 'Bo',
  authorMail: 'bo@example.invalid',
};
const wt = {
  root: '/r',
  gitDir: '/r/.git',
  commonDir: '/r/.git',
  partialClone: false,
};

describe('the user own commits', () => {
  it('marks the author when the mapped mail equals user.email in any case', () => {
    expect(withYou(ann, 'ANN@Example.invalid')).toEqual({
      ...ann,
      authorName: 'Ann (You)',
    });
    expect(withYou(bo, 'ann@example.invalid')).toBe(bo);
    expect(withYou(ann, undefined)).toBe(ann);
  });

  it.each<[string, () => ReturnType<LensDependencies['readUser']>]>([
    ['throws', () => Promise.reject(new Error('spawn'))],
    [
      'is ended',
      async () => ({ ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }),
    ],
  ])(
    'keeps the names when git %s, has a word for the user, and asks again',
    async (_, breakOff) => {
      const commits: CommitInfoReader = {
        read: async () => ({ ok: true, value: new Map([[A, ann]]) }),
      };
      let isBroken = true;
      let reads = 0;
      const reader = createYouReader(commits, async () => {
        reads += 1;
        return isBroken ? breakOff() : { ok: true, value: { name: 'Ann' } };
      });
      const name = async () => {
        const read = await reader.read(wt, [A]);
        return read.ok && read.value.get(A)?.authorName;
      };
      expect([await name(), reads]).toEqual(['Ann', 1]);
      expect([await reader.userName(wt), reads]).toEqual(['You', 2]);
      isBroken = false;
      expect([await name(), reads]).toEqual(['Ann', 3]);
      // An email that is not set is known by now.
      expect([await name(), reads]).toEqual(['Ann', 3]);
    },
  );

  it('has a word in the place of an empty name', () => {
    expect(ownName('Ann')).toBe('Ann (You)');
    expect(ownName(' ')).toBe('You');
  });

  it('has a word for the user in a line that is shared, and the name of anybody else', () => {
    expect([ownName('Ann'), 'Ann', 'You'].map(nameInLine)).toEqual([
      ...['You', 'Ann', 'You'],
    ]);
  });

  it('has the word in the place of a name of the user that has no room, and cuts that of another one', () => {
    const toTen = (name: string) => cutColumns(name, 10);
    expect(cutName('Ann (You)', toTen)).toBe('Ann (You)');
    expect(cutName('Maximiliana (You)', toTen)).toBe('You');
    expect(cutName('Maximiliana', toTen)).toBe('Maximilia…');
    expect(cutName('You', toTen)).toBe('You');
  });

  it('reads the user once per worktree, and marks them in what it reads and by their name', async () => {
    const commits: CommitInfoReader = {
      read: async () => ({
        ok: true,
        value: new Map([
          [A, ann],
          [B, bo],
        ]),
      }),
    };
    const asked: string[] = [];
    const reader = createYouReader(commits, async (worktree) => {
      asked.push(worktree.gitDir);
      return {
        ok: true,
        value: { name: 'Ann B.', email: 'ann@example.invalid' },
      };
    });
    await reader.read(wt, [A, B]);
    const read = await reader.read(wt, [A, B]);
    expect(await reader.userName(wt)).toBe('Ann B. (You)');
    expect(asked).toEqual(['/r/.git']);
    expect(
      read.ok && [...read.value.values()].map((info) => info.authorName),
    ).toEqual(['Ann (You)', 'Bo']);
  });

  it('remembers the last commits of the user that were read, of each worktree', async () => {
    const reader = createYouReader(
      {
        read: async (_wt, ids) => ({
          ok: true,
          value: new Map(ids.map((id) => [id, id === B ? bo : ann])),
        }),
      },
      async () => ({ ok: true, value: { email: 'ann@example.invalid' } }),
    );
    expect(reader.ownCommits(wt)).toEqual([]);
    expect(await reader.userName(wt)).toBe('You');
    await reader.read(wt, [A, B]);
    expect(reader.ownCommits(wt)).toEqual([A]);
    expect(reader.ownCommits({ ...wt, gitDir: '/other/.git' })).toEqual([]);
    const others = Array.from({ length: 16 }, (_, at) => `c${at}`);
    await reader.read(wt, others.slice(1));
    await reader.read(wt, [A]);
    await reader.read(wt, others.slice(0, 1));
    expect(reader.ownCommits(wt).slice(0, 2)).toEqual(['c0', A]);
    expect(reader.ownCommits(wt)).toHaveLength(16);
  });
});
