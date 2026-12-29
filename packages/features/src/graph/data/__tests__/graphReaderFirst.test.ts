// filid:contract AC-graph-data-first
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addCommits } from '@plumbline/tools/src/__tests__/helpers/addCommits';
import {
  countingRunner,
  testRunner,
} from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { GitRunError, type GitRunner, type Sha } from '@plumbline/tools/git';
import { createGraphReader } from '../lib/reader/createGraphReader';
import type { CommitText } from '../types/commitText';
import type { GraphRequest } from '../types/graphReader';
import type { GraphPiece } from '../types/graphRows';
import { graphRowsOf } from './helpers/graphRowsOf';
import { NOTHING } from './helpers/readerFixture';

/** The commits above that of `HEAD`. */
const ABOVE = 1_200;

/** On a busy machine all rows can come at once, and there is no piece after the first one then. */
const inSmallParts = (): GitRunner => {
  const inner = testRunner();
  const size = 4_096;
  return {
    ...inner,
    stream: async function* (...call) {
      for await (const chunk of inner.stream(...call)) {
        for (let at = 0; at < chunk.length; at += size) {
          yield chunk.subarray(at, at + size);
        }
      }
    },
  };
};

describe('the first rows that are told at all', () => {
  let repository: TestRepository;
  beforeEach(() => {
    repository = TestRepository.create();
    addCommits(repository, 2_000, (at) => `Commit ${at}`);
    repository.run(['checkout', '-q', '-b', 'old', `main~${ABOVE}`]);
  });
  afterEach(() => repository.dispose());

  type Texts = ReadonlyMap<Sha, CommitText> | undefined;
  const setUp = (from: GitRunner = testRunner()) => {
    const { calls, runner } = countingRunner(from);
    const told: {
      readonly piece: GraphPiece;
      readonly texts: Texts;
      readonly at: number;
    }[] = [];
    const reader = createGraphReader(
      { runner, nowSeconds: () => 1_700_100_000 },
      {
        onRefs: () => {},
        onPiece: (piece, texts) =>
          told.push({ piece, texts, at: performance.now() }),
      },
    );
    const request: GraphRequest = {
      ...{ worktree: repository.worktree(), choice: {} },
      ...{ order: 'date', firstParentOnly: false },
    };
    const logs = () =>
      calls.splice(0).filter(([, name]) => name === 'log').length;
    return { reader, request, told, logs };
  };
  /** The titles that came with a piece, by the rows of the graph. */
  const titled = ({ piece, texts }: { piece: GraphPiece; texts: Texts }) =>
    graphRowsOf([piece]).map(({ commit }) => texts?.get(commit)?.title);

  // The runner of a test has one place for calls in the background, as on a machine with two processors.
  it('have the commit of `HEAD` among them, with the texts of the rows there', async () => {
    const { reader, request, told } = setUp(inSmallParts());
    expect((await reader.read(request)).ok).toBe(true);
    const [first, ...others] = told;
    const titles = titled(first!);
    expect(titles.length).toBeGreaterThanOrEqual(ABOVE + 100);
    for (const row of [ABOVE - 100, ABOVE, ABOVE + 99]) {
      expect(titles[row]).toBe(`Commit ${1_999 - row}`);
    }
    // Nobody sees the others yet, and they are read behind these.
    expect(titles[0]).toBeUndefined();
    // Those at the top were read too, and come with the next piece for a user who goes there.
    const [second, ...later] = others;
    const top = graphRowsOf([first!.piece])[0]?.commit ?? '';
    expect(second?.texts?.get(top)?.title).toBe('Commit 1999');
    expect(later.every(({ texts }) => texts === undefined)).toBe(true);
  });

  it('are alone for some frames, so that a page draws them', async () => {
    repository.run(['checkout', '-q', 'main']);
    addCommits(repository, 11_000, (at) => `Later ${at}`);
    const { reader, request, told } = setUp();
    expect((await reader.read(request)).ok).toBe(true);
    expect(told.length).toBeGreaterThan(1);
    expect(told[1]!.at - told[0]!.at).toBeGreaterThanOrEqual(35);
  });

  it('are the only ones with their texts', async () => {
    const { logs, reader, request, told } = setUp();
    await reader.read(request);
    // Those at the top, and those around `HEAD`.
    expect(logs()).toBe(2);
    told.length = 0;
    repository.run(['commit', '-q', '--allow-empty', '-m', 'On top']);
    await reader.read(request, { ...NOTHING, head: true });
    expect(told[0]?.texts).toBeUndefined();
    expect(logs()).toBe(0);
  });

  it('are asked for once where `HEAD` is at the top, and wait for no `HEAD` that is not shown', async () => {
    repository.run(['checkout', '-q', 'main']);
    const top = setUp();
    await top.reader.read(top.request);
    expect(top.logs()).toBe(1);
    const titles = titled(top.told[0]!);
    expect([titles[0], titles[299]]).toEqual(['Commit 1999', 'Commit 1700']);
    const picked = setUp();
    const onlyBranches = ['refs/heads/old'];
    await picked.reader.read({ ...picked.request, choice: { onlyBranches } });
    expect(titled(picked.told[0]!)[0]).toBe(`Commit ${1_999 - ABOVE}`);
  });

  it('come without texts when git cannot give them', async () => {
    const inner = testRunner();
    const { reader, request, told } = setUp({
      ...inner,
      stream: async function* (wt, args, options) {
        if (args[0] === 'log') {
          throw new GitRunError({ kind: 'cancelled' });
        }
        yield* inner.stream(wt, args, options);
      },
      run: async (wt, args, options) =>
        args[0] === 'log'
          ? { ok: false, error: { kind: 'cancelled' } }
          : inner.run(wt, args, options),
    });
    expect((await reader.read(request)).ok).toBe(true);
    expect(titled(told[0]!)[0]).toBeUndefined();
  });
});
