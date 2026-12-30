// filid:contract AC-pr-trace-entries
import { beforeEach, describe, expect, it } from 'vitest';
import type { CacheStore } from '#tools/cache-store';
import { createMemoryCacheStore } from '#tools/cache-store/lib/memory/createMemoryCacheStore';
import type { GithubRepository } from '#tools/github';
import {
  ENTRY_LAYOUT,
  ENTRY_NAMESPACE,
  STORED_ANSWERS,
} from '../constants/entryFormat';
import { encodeEntry } from '../lib/entry/encodeEntry';
import { entryKey } from '../lib/entry/entryKey';
import { readEntry } from '../lib/entry/readEntry';
import { writeEntry } from '../lib/entry/writeEntry';
import type { PullChoice } from '../types/pullChoice';
import type { StorableAnswer, StoredAnswer } from '../types/storedAnswer';

const COMMIT = 'ab'.repeat(20);
const REPOSITORY: GithubRepository = {
  host: 'github.com',
  kind: 'github',
  owner: 'Own',
  repo: 'Repo',
};
const NOW = 1_800_000_000;
const PICTURE = 'https://a.example/u/1';
const FOUND: StoredAnswer = {
  kind: 'found',
  picture: PICTURE,
  pulls: [
    {
      number: 1284,
      mergedAt: 1_700_000_000,
      repository: { owner: 'Up', repo: 'Repo' },
      title: 'Tïtle',
    },
    {
      number: 7,
      mergedAt: 1_700_000_001,
      repository: { owner: 'o', repo: 'r' },
    },
  ],
};
const NONE: StoredAnswer = {
  kind: 'none',
  checkedAt: NOW,
  picture: PICTURE,
};
const LOCAL: StoredAnswer = {
  kind: 'local',
  answer: { number: 7, note: 'outer' },
  reference: 'refs/remotes/origin/HEAD',
};
const SEARCH: StoredAnswer = { kind: 'search', isOpen: true };

/** The answer whose storing gives this entry. */
const storable = (answer: StoredAnswer): StorableAnswer => {
  if (answer.kind === 'local' || answer.kind === 'search') {
    return answer;
  }
  if (answer.kind === 'none') {
    const { picture, refuted } = answer;
    const choice = { kind: 'none', certain: true, refuted } as const;
    return { kind: 'github', choice, pulls: [], askedAt: NOW, picture };
  }
  const pulls = answer.pulls.map((pull) => ({
    ...pull,
    state: 'merged' as const,
  }));
  const [chosen] = answer.pulls;
  return {
    kind: 'github',
    choice: {
      ...{ ...chosen, kind: 'merged', certain: true },
      fromTitle: answer.fromTitle,
    },
    pulls,
    askedAt: NOW,
    picture: answer.picture,
  };
};

describe('the stored answers', () => {
  let store: CacheStore;
  beforeEach(() => (store = createMemoryCacheStore()));
  const write = (answer: StoredAnswer) =>
    writeEntry(store, REPOSITORY, COMMIT, storable(answer));
  const read = (now = NOW, repository = REPOSITORY) =>
    readEntry(store, repository, COMMIT, now, [...STORED_ANSWERS, 'local']);

  it('has these key and value bytes', async () => {
    const key = entryKey('found', REPOSITORY, COMMIT);
    expect(Buffer.from(key).toString()).toBe(
      `plumbline-pr\0${4}\0found\0github.com\0own/repo\0${COMMIT}`,
    );
    await write(FOUND);
    const value = await store.get(ENTRY_NAMESPACE, key);
    expect(Buffer.from(value ?? []).toString('latin1')).toBe(
      'PLPR\x04\0\x01\x02' +
        '\x15\0https://a.example/u/1' +
        '\x04\x05\0\0' +
        '\x00\xf1\x53\x65' +
        '\x07\0Up/Repo' +
        '\x06\0T\xc3\xaftle' +
        '\x07\0\0\0' +
        '\x01\xf1\x53\x65' +
        '\x03\0o/r' +
        '\0\0',
    );
  });

  it.each<[string, StoredAnswer]>([
    ['a merged pull request', FOUND],
    ['no pull request', NONE],
    [
      'a merged pull request without a picture',
      { kind: 'found', pulls: FOUND.pulls },
    ],
    ['no pull request without a picture', { kind: 'none', checkedAt: NOW }],
    [
      'a pull request its title names, merged when it was written',
      { ...FOUND, fromTitle: 'same-time' },
    ],
    [
      'a pull request its title names, merged at another time',
      { ...FOUND, fromTitle: 'other-time' },
    ],
    ['no pull request, nor one its title names', { ...NONE, refuted: 9 }],
    ['a doubtful local answer', LOCAL],
    [
      'a refused local answer',
      {
        ...LOCAL,
        answer: { number: 7, note: 'guard-refused' },
      },
    ],
    ['a local answer without a doubt', { ...LOCAL, answer: { number: 7 } }],
  ])('gives back %s', async (_, answer) => {
    await write(answer);
    expect(await read()).toEqual(answer);
  });

  it('tells of an open and an ended search under a key that no version before reads', async () => {
    const key = `plumbline-pr\0${4}\0search\0github.com\0own/repo\0${COMMIT}`;
    for (const [isOpen, last] of [
      [true, '\x01'],
      [false, '\0'],
    ] as const) {
      const search: StoredAnswer = { kind: 'search', isOpen };
      await write(search);
      const value = await store.get(ENTRY_NAMESPACE, Buffer.from(key));
      expect(Buffer.from(value ?? []).toString('latin1')).toBe(
        `PLPR\x04\0\x05${last}`,
      );
      const said = readEntry(store, REPOSITORY, COMMIT, NOW, ['search']);
      expect(await said).toEqual(search);
      expect(await read()).toBeUndefined();
    }
  });

  it('stores no answer of GitHub that is not sure', async () => {
    const repository = { owner: 'o', repo: 'r' };
    const unsure: PullChoice[] = [
      { kind: 'merged', number: 1, mergedAt: 1, repository, certain: false },
      { kind: 'open', number: 1, repository },
      { kind: 'none', certain: false },
      { kind: 'unknown-commit' },
      { kind: 'incomplete' },
    ];
    for (const choice of unsure) {
      const answer = {
        kind: 'github',
        choice,
        pulls: [],
        askedAt: NOW,
      } as const;
      await writeEntry(store, REPOSITORY, COMMIT, answer);
    }
    expect((await store.stats()).entries).toBe(0);
  });

  it('keeps only the merged ones, up to the limit, and none without the chosen one', async () => {
    const repository = { owner: 'o', repo: 'r' };
    const pull = (number: number, state: 'open' | 'closed' | 'merged') => ({
      number,
      state,
      repository,
      title: `Title ${number}`,
      ...(state === 'merged' && { mergedAt: number }),
    });
    const choice: PullChoice = {
      ...{ kind: 'merged', number: 1, mergedAt: 1, repository },
      certain: true,
    };
    const answer = { kind: 'github', choice, askedAt: NOW } as const;
    const pulls = [
      pull(1, 'merged'),
      pull(2, 'open'),
      pull(3, 'closed'),
      ...[4, 5, 6].map((number) => pull(number, 'merged')),
    ];
    await writeEntry(store, REPOSITORY, COMMIT, { ...answer, pulls });
    expect(await read()).toEqual({
      kind: 'found',
      pulls: [1, 4, 5].map((number) => ({
        number,
        mergedAt: number,
        repository,
        title: `Title ${number}`,
      })),
    });
  });

  it('rejects a time that does not fit, and does not throw', async () => {
    const choice: PullChoice = { kind: 'none', certain: true };
    const answer = {
      kind: 'github',
      choice,
      pulls: [],
      askedAt: NOW * 1000,
    } as const;
    const writing = writeEntry(store, REPOSITORY, COMMIT, answer);
    await expect(writing).rejects.toBeInstanceOf(RangeError);
  });

  it('reads found, then none, then local, whatever was written last', async () => {
    await write(LOCAL);
    expect(await read()).toEqual(LOCAL);
    await write(NONE);
    await write(LOCAL);
    expect(await read()).toEqual(NONE);
    await write(FOUND);
    await write(NONE);
    await write(LOCAL);
    expect(await read()).toEqual(FOUND);
  });

  it('forgets "no pull request" after a day and when the clock went back', async () => {
    await write(LOCAL);
    await write(NONE);
    const day = 86_400;
    expect(await read(NOW + day - 1)).toEqual(NONE);
    expect(await read(NOW + day)).toEqual(LOCAL);
    expect(await read(NOW - 1)).toEqual(LOCAL);
  });

  it('keeps hosts, repositories and commits apart, and ignores case in names', async () => {
    await write(FOUND);
    const sameName = { ...REPOSITORY, host: 'GitHub.com', owner: 'own' };
    expect(await read(NOW, sameName)).toEqual(FOUND);
    for (const change of [{ host: 'ghe.example' }, { repo: 'other' }]) {
      const other = { ...REPOSITORY, ...change };
      expect(await read(NOW, other)).toBeUndefined();
    }
    const later = readEntry(
      ...([store, REPOSITORY, 'cd'.repeat(20), NOW] as const),
      STORED_ANSWERS,
    );
    expect(await later).toBeUndefined();
  });

  it('passes over an entry of the kind 4, under its own key and any other', async () => {
    const bytes = Uint8Array.from(
      Buffer.from(
        'PLPR\x04\0\x04\x01' +
          '\x04\0\0\0' +
          '\x00\xf1\x53\x65' +
          '\x03\0o/r' +
          '\x04\0Four',
        'latin1',
      ),
    );
    const own = `plumbline-pr\0${4}\0mentioned\0github.com\0own/repo\0${COMMIT}`;
    const keys = (['found', 'none', 'local'] as const).map((kind) =>
      entryKey(kind, REPOSITORY, COMMIT),
    );
    for (const key of [Uint8Array.from(Buffer.from(own)), ...keys]) {
      await store.put(ENTRY_NAMESPACE, key, bytes);
    }
    expect(await read()).toBeUndefined();
    await write(FOUND);
    expect(await read()).toEqual(FOUND);
    // 3 was that of a local answer which a shallow clone could have made wrong.
    expect(Object.values(ENTRY_LAYOUT.kinds)).not.toContain(3);
    expect(Object.values(ENTRY_LAYOUT.kinds)).not.toContain(4);
  });

  it.each<[string, StoredAnswer]>([
    ['found', FOUND],
    ['none', NONE],
    ['local', LOCAL],
    ['search', SEARCH],
  ])('reads every damaged %s entry as a miss', async (kind, answer) => {
    await write(answer);
    const key = entryKey(answer.kind, REPOSITORY, COMMIT);
    const value = Buffer.from((await store.get(ENTRY_NAMESPACE, key)) ?? []);
    const damaged = [
      ...Array.from({ length: value.length }, (_, n) => value.subarray(0, n)),
      Buffer.concat([value, Buffer.from('x')]),
      ...[0, 4, 6, 7].map((at) => {
        const changed = Buffer.from(value);
        changed[at] = 0xff;
        return changed;
      }),
    ];
    for (const bytes of damaged) {
      await store.put(ENTRY_NAMESPACE, key, Uint8Array.from(bytes));
      const said = await readEntry(store, REPOSITORY, COMMIT, NOW, [
        answer.kind,
      ]);
      expect(said, `${kind} ${bytes.toString('hex')}`).toBeUndefined();
    }
  });

  it('marks the notes of a local answer with these bits', () => {
    const flags = (['outer', 'guard-refused'] as const).map(
      (note) =>
        encodeEntry({
          ...LOCAL,
          answer: { number: 7, note },
        } as StoredAnswer)[7],
    );
    expect(flags).toEqual([1, 2]);
  });
});
