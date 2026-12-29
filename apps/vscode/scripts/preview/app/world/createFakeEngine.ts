import {
  BLAME_ERROR,
  BLAME_SOURCE,
  type BlameAnswer,
  type BlameEngine,
  type BlameError,
  type BlameGroup,
  type CommitBlame,
} from '@plumbline/core/tools/blame-engine';
import type { Result } from '@plumbline/core/tools/git';
import { BEFORE, CAST } from './cast';
import type { World } from './world';

/** The id blame gives to lines that are not committed. */
const UNCOMMITTED = '0'.repeat(40);

const never = () => new Promise<never>(() => undefined);

/** Lays the rows out from the first line on; the last one ends with the file. */
const groupsOf = ({ rows }: World, lineCount: number): BlameGroup[] => {
  let next = 1;
  return rows.map(({ of, lines, more }) => {
    const finalLine = next;
    const count = lines ?? lineCount + 1 - finalLine;
    next += count;
    return {
      commit: of === 'uncommitted' ? UNCOMMITTED : CAST[of].commit,
      origLine: finalLine,
      finalLine,
      count,
      previousCommit: BEFORE,
      ...more,
    };
  });
};

/**
 * Answers every blame of a scene from its rows, without git.
 * @param lineCountOf - Gives the lines of a file by its path, as blame counts them.
 */
export function createFakeEngine(
  world: World,
  lineCountOf: (path: string) => number,
): BlameEngine {
  const tableOf = (path: Uint8Array) => {
    const lineCount = lineCountOf(Buffer.from(path).toString());
    return { lineCount, groups: groupsOf(world, lineCount) };
  };
  let isFetched = false;
  const failure = world.isUntracked
    ? { kind: BLAME_ERROR.notBlameable }
    : world.failure;
  const answer = async (
    _wt: unknown,
    path: Uint8Array,
  ): Promise<Result<BlameAnswer, BlameError>> =>
    failure !== undefined && !isFetched
      ? { ok: false, error: failure }
      : {
          ok: true,
          value: {
            source: world.rows.some(({ of }) => of === 'uncommitted')
              ? BLAME_SOURCE.workingTree
              : BLAME_SOURCE.git,
            blame: tableOf(path),
            ...(world.ignoreFile && { ignoreFile: world.ignoreFile }),
          },
        };
  const ofFile: CommitBlame = {
    blameFile: (wt, path, _head, _signal, onProgress) => {
      if (world.arrives === 'first-row-only') {
        const { groups, lineCount } = tableOf(path);
        onProgress?.(groups.slice(0, 1), lineCount);
      }
      return world.arrives === undefined ? answer(wt, path) : never();
    },
    blameWithMarks: answer,
    fetchAndBlame: async (wt, path) => {
      if (world.fetch === 'never-ends') {
        return never();
      }
      if (world.fetch === 'fails') {
        const kind = BLAME_ERROR.fetchFailed;
        return { ok: false, error: { kind, reason: 'exit' } };
      }
      isFetched = true;
      return answer(wt, path);
    },
  };
  return {
    ...ofFile,
    ofCommit: ofFile,
    blameContents: answer,
    recheck: async () => ({ ok: true, value: false }),
  };
}
