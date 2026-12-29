import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  readChanges,
  visibleFiles,
} from '@plumbline/core/features/pull-request/diff';
import { comparisonOf } from '@plumbline/core/src/features/pull-request/diff/__tests__/helpers/comparisonOf';
import { judgeChanges } from '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/judgeChanges';
import { stripComments } from '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/stripComments';
import type { PullReview } from '@plumbline/core/tools/github';
import { clientSetup } from '@plumbline/core/src/tools/github/__tests__/helpers/clientSetup';
import { reviewAnswers } from '#vscode/__tests__/extension/reviewAnswers';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { diffOf } from '../app/review/answers/diffOf';
import { isExcluded } from '../app/review/answers/isExcluded';
import { summaryOf } from '../app/review/answers/summaryOf';
import { withoutComments } from '../app/review/answers/withoutComments';
import { FILTERS } from '../app/review/filters';
import { PULLS } from '../app/review/pulls';

const NOW = Date.UTC(2026, 11, 24) / 1000;
const REPOSITORY = {
  ...{ host: 'github.com', kind: 'github' as const, owner: 'o', repo: 'r' },
};
const ALL = Object.values(PULLS).flat();
/** The fake knows no list of merged or closed ones. */
const OPEN = ALL.filter(({ state }) => state === 'open');
const BY_NUMBER = ALL.map((pull) => [pull.number, pull] as const);
const FILES = ALL.flatMap(({ files }) => files);
/** The words of GitHub for those of the product. */
const DECISIONS = {
  approved: 'APPROVED',
  'changes-requested': 'CHANGES_REQUESTED',
  'review-required': 'REVIEW_REQUIRED',
};
const CHECKS = { passed: 'SUCCESS', failed: 'FAILURE', pending: 'PENDING' };
const wordsOf = ({ checks, decision }: PullReview) => ({
  ...(decision && { decision: DECISIONS[decision] }),
  ...(checks && checks !== 'unknown' && { checks: CHECKS[checks] }),
});

describe('what the preview answers to the reviewer', () => {
  let repository: TestRepository | undefined;
  let setup: Awaited<ReturnType<typeof clientSetup>> | undefined;
  afterEach(() => {
    repository?.dispose();
    setup?.dispose();
    [repository, setup] = [undefined, undefined];
  });

  it.each(BY_NUMBER)(
    'is of the files of #%i what git tells of the same texts, and hides those that git hides',
    async (_, pull) => {
      const made = (repository = TestRepository.create());
      const put = (name: string, text?: string | Uint8Array) =>
        text === undefined || made.write(name, Buffer.from(text));
      put('same.txt', 'It is on both sides.\n');
      pull.files.forEach((one) => put(one.oldPath ?? one.path, one.before));
      const base = made.commit('Base');
      pull.files.forEach(({ after, before, newMode, oldPath, path: name }) => {
        if (before !== undefined) {
          fs.rmSync(path.join(made.root, oldPath ?? name));
        }
        put(name, after);
        if (newMode !== undefined) {
          expect(newMode).toBe('100755');
          made.makeExecutable(name);
        }
      });
      const head = made.commit('Head');
      const wt = made.worktree();
      const read = await readChanges(testRunner(), wt, { base, head });
      const real = read.ok ? read.value : [];
      const { facts, files } = diffOf(pull);
      // An id of the preview is none of a content, but a side without a file has none on both.
      const withoutIds = (all: typeof files) =>
        all.map(({ newId, oldId, ...rest }) => ({
          ...rest,
          has: [oldId, newId].map((id) => Number(`0x${id}`) > 0),
        }));
      expect(withoutIds(files)).toEqual(withoutIds(real));
      const diff = { base, facts: { ...facts, head }, files: real };
      for (const { exclude } of FILTERS) {
        const left = await visibleFiles(testRunner(), wt, diff, exclude);
        expect(left.ok && left.value.map((one) => one.path)).toEqual(
          files
            .map((one) => one.path)
            .filter((name) => !isExcluded(name, exclude)),
        );
      }
    },
  );

  it('is of comments what the product finds in the same texts', () => {
    const judged = FILES.flatMap(({ after, before, path: name, verdict }) =>
      /\.ts$/.test(name) &&
      typeof before === 'string' &&
      typeof after === 'string'
        ? [{ after, before, name, verdict }]
        : [],
    );
    expect(judged.length).toBeGreaterThan(4);
    for (const { after, before, name, verdict } of judged) {
      const none = { kind: 'judged', isCommentsOnly: false, changes: [] };
      const found = judgeChanges(comparisonOf(name, before, after));
      expect([name, found]).toEqual([name, verdict ?? none]);
      for (const text of [before, after]) {
        const left = stripComments({ name, text });
        expect(withoutComments(text)).toEqual({
          ...{ text: left?.text, lines: left?.lines },
        });
      }
    }
  });

  it('is of a pull request what the product reads from an answer of GitHub', async () => {
    const pulls = OPEN.map((one) => {
      const { additions, deletions, files } = diffOf(one).facts;
      return {
        ...{ ...one, files, additions, deletions, ...wordsOf(one.review) },
        updatedAt: summaryOf(one, NOW).updatedAt,
      };
    });
    const { client } = (setup = await clientSetup(
      (request) => reviewAnswers(request, pulls) ?? { status: 404 },
    ));
    const all = { whose: 'all', state: 'open' } as const;
    expect(await client.pulls(REPOSITORY, all)).toMatchObject({
      value: { pulls: OPEN.map((one) => summaryOf(one, NOW)) },
    });
    const numbers = OPEN.map(({ number }) => number);
    expect(await client.pullMarks(REPOSITORY, numbers)).toEqual({
      ...{
        ok: true,
        value: new Map(OPEN.map((one) => [one.number, one.review])),
      },
    });
    for (const one of OPEN) {
      const opened = await client.openedPull(REPOSITORY, one.number);
      expect(opened).toMatchObject({
        value: { facts: diffOf(one).facts, ...one.review },
      });
    }
  });
});
