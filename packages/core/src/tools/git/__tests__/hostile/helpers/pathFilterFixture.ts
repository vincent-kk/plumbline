import type { GitRunner, PathFilter } from '#core/tools/git/types/gitRunner';
import { baseRepository, type BaseRepository } from './baseRepository';

/** The repository of card `git-11` on top of the base history. */
export interface PathFilterFixture extends BaseRepository {
  /** The commit that adds a.md, sub/b.md, c.ts, sub/d.ts, e.txt and G.TS. */
  readonly added: string;
  /** The commit that changes a.md, sub/b.md, c.ts, sub/d.ts and G.TS. */
  readonly changed: string;
  /** The commit that renames c.ts to moved.ts without changing it. */
  readonly renamed: string;
}

/** The filter of card `git-11`: keep TypeScript files, drop Markdown files. */
export const CARD_FILTER: PathFilter = {
  include: ['**/*.ts'],
  exclude: ['**/*.md'],
};

/** Arguments of the two path-filter listings, without their revisions. */
export const LIST_DIFF = [
  'diff',
  '--name-only',
  '-z',
  '--no-relative',
  '--no-renames',
  '--no-ext-diff',
];
export const LIST_LOG = [
  'log',
  '--format=',
  '--name-only',
  '-z',
  '--no-relative',
  '--no-renames',
  '--no-ext-diff',
  '--diff-merges=separate',
  '--no-show-signature',
];

/**
 * Builds the base history plus the two commits of card `git-11`.
 *
 * @returns The fixture; the caller disposes `repository`.
 */
export function pathFilterFixture(): PathFilterFixture {
  const base = baseRepository();
  // G.TS matches **/*.ts only case-insensitively, so it shows GIT_ICASE_PATHSPECS at work.
  for (const file of [
    'a.md',
    'sub/b.md',
    'c.ts',
    'sub/d.ts',
    'e.txt',
    'G.TS',
  ]) {
    base.repository.write(file, 'one\n');
  }
  const added = base.repository.commit('add files');
  for (const file of ['a.md', 'sub/b.md', 'c.ts', 'sub/d.ts', 'G.TS']) {
    base.repository.write(file, 'two\n');
  }
  const changed = base.repository.commit(
    'change a.md, sub/b.md, c.ts, sub/d.ts and G.TS',
  );
  base.repository.run(['mv', 'c.ts', 'moved.ts']);
  const renamed = base.repository.commit('rename c.ts to moved.ts');
  return { ...base, added, changed, renamed };
}

/**
 * Runs both path-filter listings through the layer.
 *
 * @returns `diff=<names>; log=<names>`, or the failure kinds, for comparison.
 */
export async function filteredListings(
  runner: GitRunner,
  fixture: PathFilterFixture,
): Promise<string> {
  const wt = { root: fixture.repository.root };
  const diff = await runner.runPathFiltered(
    wt,
    [...LIST_DIFF, fixture.added, fixture.changed],
    CARD_FILTER,
  );
  const log = await runner.runPathFiltered(
    wt,
    [...LIST_LOG, `${fixture.added}..${fixture.changed}`],
    CARD_FILTER,
  );
  const names = (bytes: Uint8Array) =>
    Buffer.from(bytes).toString().split('\0').filter(Boolean).sort().join(',');
  return `diff=${diff.ok ? names(diff.value) : diff.error.kind}; log=${log.ok ? names(log.value) : log.error.kind}`;
}
