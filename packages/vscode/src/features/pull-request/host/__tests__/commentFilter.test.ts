// filid:contract AC-pr-review-comment-filter
import { describe, expect, it, vi } from 'vitest';
import type {
  ChangedFile,
  CommentJudge,
  CommentVerdict,
} from '@plumbline/core/features/pull-request/diff';
import { judgeFilters } from '../lib/state/judgeFilters';
import type { Comparison, Filter } from '../types/review';
import { BASE, changed, HEAD, UPSTREAM, WORKTREE } from './helpers/reviewSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const PLACE = { ...UPSTREAM, worktree: WORKTREE };
const judged = (isCommentsOnly: boolean): CommentVerdict => ({
  ...{ kind: 'judged', changes: [], isHead: () => false, isCommentsOnly },
});
const not = (why: 'language' | 'syntax' | 'size' | 'unread') =>
  ({ kind: 'not-judged', why }) as const;
/** What is known of each file, by its name. */
const VERDICTS: Record<string, CommentVerdict> = {
  'words.ts': judged(true),
  'code.ts': judged(false),
  'words.test.ts': judged(true),
  'a.py': not('language'),
  'wrong.ts': not('syntax'),
  'large.ts': not('size'),
  'gone.ts': not('unread'),
};
const FILES = Object.keys(VERDICTS).map((name) => changed(name));
const COMPARISON = { of: '', base: BASE, head: HEAD, files: FILES };
const COMMENTS: Filter = {
  ...{ name: 'Comments', exclude: [], hideCommentOnly: true },
};

describe('a filter for files that differ in comments alone', () => {
  const setUp = (
    filters: readonly Filter[],
    judgeAll?: CommentJudge['judgeAll'],
    isRefused = false,
  ) => {
    const asked: string[] = [];
    const ends = new AbortController();
    const comments = {
      judgeAll:
        judgeAll ??
        (async (
          _: unknown,
          { base, head }: { base: string; head: string },
          files: readonly ChangedFile[],
        ) => {
          asked.push(`${base} ${head}`, ...files.map(({ path }) => path));
          return files.map(({ path }) => VERDICTS[path]!);
        }),
    };
    const run = (
      given: Pick<CommentJudge, 'judgeAll'> | null = comments,
      comparison: Comparison = COMPARISON,
    ) =>
      judgeFilters(
        {
          filters: () => filters,
          visibleFiles: async (_, { files }, rules) =>
            isRefused
              ? { ok: false, error: { kind: 'rule-refused' } }
              : {
                  ok: true,
                  value: files.filter(
                    ({ path }) => !rules.some((rule) => path.includes(rule)),
                  ),
                },
          nowSeconds: () => 0,
          ...(given && { comments: given }),
        },
        PLACE,
        comparison,
        new Set(filters.map(({ name }) => name)),
        ends.signal,
      );
    return { asked, ends, run };
  };
  const names = (files: readonly ChangedFile[] = []) =>
    files.map(({ path }) => path);

  it('hides them, and tells how many of the others are not judged', async () => {
    const { asked, run } = setUp([COMMENTS]);
    const state = await run();
    expect(names(state?.visible)).toEqual([
      ...['code.ts', 'a.py', 'wrong.ts', 'large.ts', 'gone.ts'],
    ]);
    // One in another language is not among them.
    expect(state?.applied?.get('Comments')).toEqual({ hidden: 2, unjudged: 3 });
    expect(asked[0]).toBe(`${BASE} ${HEAD}`);
  });

  it('does not judge what its paths hide, and counts no file twice', async () => {
    const { asked, run } = setUp([
      { ...COMMENTS, exclude: ['.test.', 'wrong', 'large', 'gone'] },
    ]);
    const state = await run();
    expect(names(state?.visible)).toEqual(['code.ts', 'a.py']);
    expect(state?.applied?.get('Comments')).toEqual({ hidden: 5 });
    expect(asked.slice(1)).toEqual(['words.ts', 'code.ts', 'a.py']);
  });

  it('is judged apart from the other filters', async () => {
    const paths = { name: 'Paths', exclude: ['words.ts', 'code.ts'] };
    const { run } = setUp([paths, COMMENTS]);
    const state = await run();
    expect(names(state?.visible)).toEqual([
      ...['a.py', 'wrong.ts', 'large.ts', 'gone.ts'],
    ]);
    expect(state?.applied).toEqual(
      new Map([
        ['Paths', { hidden: 2 }],
        ['Comments', { hidden: 2, unjudged: 3 }],
      ]),
    );
    // It says of those it counts that they are shown.
    const shown = async (...exclude: string[]) => {
      const both = setUp([COMMENTS, { name: 'Paths', exclude }]);
      return (await both.run())?.applied?.get('Comments');
    };
    expect(await shown('wrong', 'code')).toEqual({ hidden: 2, unjudged: 2 });
    expect(await shown('wrong', 'large', 'gone')).toEqual({ hidden: 2 });
  });

  it('hides nothing when its paths cannot be used, and judges nothing', async () => {
    const { asked, run } = setUp([COMMENTS], undefined, true);
    const state = await run();
    expect(state?.visible).toHaveLength(FILES.length);
    expect(state?.applied?.get('Comments')).toHaveProperty('problem');
    expect(asked).toEqual([]);
  });

  it('hides nothing without a judge, and asks none for a filter of paths alone', async () => {
    const { run } = setUp([COMMENTS]);
    expect((await run(null))?.applied?.get('Comments')).toEqual({ hidden: 0 });
    const paths = setUp([{ name: 'Paths', exclude: ['.test.'] }]);
    expect((await paths.run())?.applied?.get('Paths')).toEqual({ hidden: 1 });
    expect(paths.asked).toEqual([]);
  });

  it('hides nothing of a commit with nothing before it', async () => {
    const { asked, run } = setUp([COMMENTS]);
    const state = await run(undefined, { ...COMPARISON, base: undefined });
    expect(state?.visible).toHaveLength(FILES.length);
    expect(state?.applied.get('Comments')).toHaveProperty('problem');
    expect(asked).toEqual([]);
  });

  it('gives nothing once it is cancelled, as answers of then are none', async () => {
    const made = setUp([COMMENTS], async (_, __, files) => {
      made.ends.abort();
      return files.map(() => not('unread'));
    });
    expect(await made.run()).toBeUndefined();
  });
});
