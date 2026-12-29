import * as fs from 'node:fs';
import * as path from 'node:path';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import type { RepoWorktree } from '#core/tools/repo';
import { createMemoryCacheStore } from '#core/tools/cache-store/lib/memory/createMemoryCacheStore';
import { bytes, countedEngine } from './blameFixture';

export const numbered = (edits: Record<number, string> = {}) =>
  Array.from({ length: 10 }, (_, i) => edits[i + 1] ?? `line ${i + 1}`).join(
    '\n',
  ) + '\n';

/**
 * Commits `file` and then `count` edits of it, one line each from line `first` on.
 * @returns The edited lines, for a later version that keeps them.
 */
export function editRepeatedly(
  source: TestRepository,
  file: string,
  count: number,
  first = 1,
): Record<number, string> {
  const edits: Record<number, string> = {};
  source.write(file, numbered());
  source.commit(`Seed ${file}`);
  for (let n = 0; n < count; n++) {
    edits[first + n] = `edit ${n} of ${file}`;
    source.write(file, numbered(edits));
    source.commit(`Edit ${n} of ${file}`);
  }
  return edits;
}

/**
 * A source repository served over `file://` with filters allowed: `big.txt` changed by
 * six commits, and `renamed.txt`, which was `old.txt` until a commit renamed it with an
 * edit. `clone` makes a clone next to it, with a filter or full.
 * @param extend - Commits more to the source before anything is cloned.
 */
export function partialCloneFixture(
  extend: (source: TestRepository) => void = () => undefined,
) {
  const source = TestRepository.create();
  source.write('big.txt', numbered());
  source.write('old.txt', numbered({ 1: 'old path' }));
  source.commit('Seed both files');
  for (let n = 1; n <= 6; n++) {
    source.write(
      'big.txt',
      numbered(
        Object.fromEntries(
          Array.from({ length: n }, (_, i) => [i + 2, `edit ${i + 1}`]),
        ),
      ),
    );
    source.commit(`Edit ${n}`);
  }
  source.run(['mv', 'old.txt', 'renamed.txt']);
  source.write(
    'renamed.txt',
    numbered({ 1: 'old path', 10: 'edited in the rename' }),
  );
  source.commit('Rename with an edit');
  extend(source);
  source.run(['config', 'uploadpack.allowFilter', 'true']);
  const clones: TestRepository[] = [];
  /** Clones the source with `filter`, or in full; the clone is removed with the fixture. */
  const cloneOf = (name: string, filter?: 'blob:none' | 'tree:0') => {
    source.run(
      [
        'clone',
        '-q',
        ...(filter ? [`--filter=${filter}`] : []),
        '--no-local',
        `file://${source.root}`,
        source.sibling(name),
      ],
      { cwd: path.dirname(source.root) },
    );
    const clone = source.adopt(name);
    clones.push(clone);
    const wt: RepoWorktree = {
      ...clone.worktree(),
      partialClone: filter !== undefined,
    };
    return { clone, wt };
  };
  return {
    source,
    clone: cloneOf,
    /** The table a full clone's engine gives for `file`. */
    fullTable: async (file: string, store = createMemoryCacheStore()) => {
      const { wt, clone } = cloneOf('full');
      const { engine } = countedEngine(store);
      const answer = await engine.blameFile(wt, bytes(file), clone.head());
      return answer.ok ? answer.value.blame : undefined;
    },
    /** Promisor packs of a clone: one per fetch from the promisor remote. */
    promisorPacks: (clone: TestRepository) =>
      fs
        .readdirSync(path.join(clone.root, '.git', 'objects', 'pack'))
        .filter((name) => name.endsWith('.promisor')).length,
    dispose: () => {
      clones.forEach((clone) => clone.dispose());
      source.dispose();
    },
  };
}
