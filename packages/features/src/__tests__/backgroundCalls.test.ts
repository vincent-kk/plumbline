// filid:contract AC-features-background-calls
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  listFileHistory,
  readCommitBody,
} from '@plumbline/tools/blame-engine/history';
import { readLineDiff } from '@plumbline/tools/src/blame-engine/history/lib/readLineDiff';
import { resolveCommitId } from '@plumbline/tools/src/blame-engine/history/lib/resolveCommitId';
import {
  createBlameEngine,
  createCommitInfoReader,
  isToBeCommitted,
} from '@plumbline/tools/blame-engine';
import { createMemoryCacheStore } from '@plumbline/tools/src/cache-store/lib/memory/createMemoryCacheStore';
import type { GitRunner } from '@plumbline/tools/git';
import { READ_SUBCOMMANDS } from '@plumbline/tools/src/git/constants/pinnedInvocation';
import { isAbsentAt } from '@plumbline/tools/src/blame-engine/lib/engine/utils/isAbsentAt';
import { createKeyMemory } from '@plumbline/tools/key-memory';
import { tracerFixture } from '@plumbline/tools/src/pr-trace/__tests__/helpers/tracerFixture';
import { readConflicted } from '#features/graph/actions/lib/facts/readConflicted';
import { readGraphChanges } from '#features/graph/data/lib/changes/readGraphChanges';
import { createGraphReader } from '#features/graph/data/lib/reader/createGraphReader';
import {
  createRepoLocator,
  readCheckedOut,
  readHead,
  readUser,
  type RepoWorktree,
} from '@plumbline/tools/repo';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';

/**
 * Subcommands of the read table that no background call of these modules starts. One
 * that gets a background caller leaves this list and joins the scenario.
 */
const NOT_IN_BACKGROUND = ['version'];

/**
 * A repository with files to touch and to change, one renamed, an ignore file, and a
 * remote whose main branch lacks the newest commit it has on another one.
 */
function scenarioRepository(): TestRepository {
  const repository = TestRepository.create();
  repository.write('touched.txt', 'one\ntwo\n');
  repository.write('touched.bin', 'one\0two\n');
  repository.write('changed.txt', 'one\ntwo\n');
  repository.write('old.txt', 'one\ntwo\nthree\nfour\n');
  const first = repository.commit('Seed the files');
  repository.write('.git-blame-ignore-revs', `${first}\n`);
  repository.run(['mv', 'old.txt', 'new.txt']);
  const second = repository.commit('Rename and add the ignore file');
  repository.run(['config', 'remote.origin.url', 'https://github.com/o/r']);
  repository.run(['update-ref', 'refs/remotes/origin/main', first]);
  repository.run(['update-ref', 'refs/remotes/origin/topic', second]);
  repository.run([
    'symbolic-ref',
    'refs/remotes/origin/HEAD',
    'refs/remotes/origin/main',
  ]);
  repository.write('changed.txt', 'kept\n');
  repository.run(['stash', 'push', '-q']);
  return repository;
}

/** Installs a hook that leaves a file outside `.git` when git rewrites the index. */
function hookIndexWrites(repository: TestRepository): string {
  const ran = repository.sibling('index-written');
  const hook = path.join(repository.root, '.git/hooks/post-index-change');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, `#!/bin/sh\ntouch '${ran}'\n`);
  fs.chmodSync(hook, 0o755);
  return ran;
}

/** Reads all the graph needs, and fails when any of it cannot be read. */
async function drawGraph(runner: GitRunner, worktree: RepoWorktree) {
  const listener = { onRefs: () => {}, onPiece: () => {} };
  const graph = createGraphReader({ runner, nowSeconds: () => 0 }, listener);
  const request = {
    ...{ worktree, choice: {}, firstParentOnly: false },
    order: 'date',
  } as const;
  expect(await graph.read(request)).toMatchObject({ ok: true });
  expect(await readGraphChanges(runner, worktree)).toMatchObject({ ok: true });
}

/** Every file under `.git`, with its inode and its bytes. */
function gitFolder(repository: TestRepository): Record<string, string> {
  const root = path.join(repository.root, '.git');
  return Object.fromEntries(
    fs
      .readdirSync(root, { recursive: true, encoding: 'utf8' })
      .map((name) => path.join(root, name))
      .filter((file) => fs.statSync(file).isFile())
      .map((file) => [
        path.relative(root, file),
        `${fs.statSync(file).ino} ${fs.readFileSync(file).toString('base64')}`,
      ]),
  );
}

/** The worktree the scenario visits, in a shape whose index git may write elsewhere. */
const SHAPES: [string, (main: TestRepository) => TestRepository][] = [
  ['the main worktree', (main) => main],
  [
    'a linked worktree',
    (main) => {
      main.run(['worktree', 'add', '-q', '-b', 'linked', main.sibling('wt')]);
      return main.adopt('wt');
    },
  ],
  [
    'a split index',
    (main) => {
      main.run(['update-index', '--split-index']);
      return main;
    },
  ],
];

describe('calls without a user action', () => {
  let repository: TestRepository | undefined;
  afterEach(() => repository?.dispose());

  it.each(SHAPES)(
    'leave every byte under .git as it was in %s, also for a file whose time alone changed',
    async (_shape, open) => {
      const main = scenarioRepository();
      repository = main;
      const repo = open(main);
      repo.write('changed.txt', 'one\nchanged\n');
      const ran = hookIndexWrites(main);
      fs.rmSync(ran, { force: true });
      const started = new Set<string>();
      let isGraph = false;
      const inner = testRunner();
      const note = (
        args: readonly string[],
        { userAction, background }: Parameters<GitRunner['run']>[2] = {},
      ) => {
        expect(userAction, args.join(' ')).not.toBe(true);
        expect(background || !isGraph, args.join(' ')).toBe(true);
        started.add(args[0] ?? '');
      };
      const runner: GitRunner = {
        ...inner,
        run: (wt, args, options) => {
          note(args, options);
          return inner.run(wt, args, options);
        },
        stream: (wt, args, options) => {
          note(args, options);
          return inner.stream(wt, args, options);
        },
      };
      const keys = createKeyMemory(runner);
      const store = createMemoryCacheStore();
      const settings = { detectMovedLines: true, useIgnoreRevsFile: true };
      const engine = createBlameEngine({
        runner,
        keys,
        store,
        settings: () => settings,
      });
      const trace = async (head: string) => {
        const located = await createRepoLocator(runner).locate(
          path.join(repo.root, 'new.txt'),
        );
        if (!located.ok || located.value === undefined) {
          throw new Error('new.txt was not located');
        }
        const { worktree } = located.value;
        const { tracer, quiet } = tracerFixture({ runner });
        const shown = [head, repo.text(['rev-parse', 'origin/topic'])];
        tracer.watch('editor', worktree, shown);
        await expect
          .poll(() => shown.map((one) => tracer.get(worktree, one)))
          .not.toContainEqual(
            expect.objectContaining({ circumstance: 'looking-up' }),
          );
        await tracer.refsChanged(worktree);
        await quiet();
        tracer.dispose();
      };
      let minutes = 0;
      const visit = async () => {
        const head = await readHead(runner, { root: repo.root });
        const at = head.ok ? head.value : undefined;
        expect(at).toBeDefined();
        for (const name of [
          'touched.txt',
          'touched.bin',
          'changed.txt',
          'new.txt',
        ]) {
          const file = path.join(repo.root, name);
          const later = new Date(Date.now() - 3_600_000 + ++minutes * 60_000);
          fs.utimesSync(file, later, later);
          const located = await createRepoLocator(runner).locate(file);
          if (!located.ok || located.value === undefined || at === undefined) {
            throw new Error(`${name} was not located`);
          }
          const { worktree, path: bytes } = located.value;
          const answer = await engine.blameFile(worktree, bytes, at);
          expect(answer.ok, name).toBe(true);
          expect(
            answer.ok && answer.value.source === 'working-tree',
            name,
          ).toBe(name === 'changed.txt');
          await engine.blameWithMarks(worktree, bytes, at);
          await engine.recheck(worktree, bytes, at);
          await engine.blameContents(worktree, bytes, Buffer.from('unsaved\n'));
          await createCommitInfoReader(runner).read(worktree, [at]);
          isGraph = true;
          await drawGraph(runner, worktree);
          expect(await readConflicted(runner, worktree)).toBe(0);
          isGraph = false;
          await readUser(runner, worktree);
          await readCheckedOut(runner, worktree);
          await isAbsentAt(runner, worktree, bytes, at);
          expect(await isToBeCommitted(runner, worktree, bytes)).toBe(true);
          await readCommitBody(runner, worktree, at);
          await resolveCommitId(runner, worktree, at.slice(0, 7));
          await readLineDiff(runner, worktree, {
            commit: at,
            path: bytes,
            line: 1,
            previous: { commit: at, path: bytes },
          });
          await readLineDiff(runner, worktree, {
            ...{ commit: '0'.repeat(40), path: bytes, line: 1 },
            previous: { commit: at, path: bytes },
          });
          await listFileHistory(runner, worktree, at, bytes, 9, {
            background: true,
          });
        }
        await trace(at ?? '');
      };

      const before = gitFolder(main);
      await visit();
      settings.useIgnoreRevsFile = false;
      await visit();
      expect(gitFolder(main)).toEqual(before);
      expect(fs.existsSync(ran)).toBe(false);

      repo.write('touched.txt', 'one\ntwo\nthree\n');
      repo.commit('Move HEAD along the first parent');
      repo.write('changed.txt', 'one\nchanged again\n');
      fs.rmSync(ran, { force: true });
      const moved = gitFolder(main);
      await visit();
      expect(gitFolder(main)).toEqual(moved);
      expect(fs.existsSync(ran)).toBe(false);
      expect([...started].sort()).toEqual(
        READ_SUBCOMMANDS.filter(
          (name) => !NOT_IN_BACKGROUND.includes(name),
        ).sort(),
      );
    },
    180_000,
  );
});
