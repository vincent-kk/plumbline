// Checks on the changes of a real repository that no line of code is told as a comment.
// Usage: pnpm run vscode verify:comments --folder <repository> [--changes 600] [--commits 4000] [--endings .ts,.tsx]
// It takes the newest changed files, judges them as the extension does, and makes in each old file only the
// changes that are told as comments. esbuild, whose parser is not that of the judge, must then make the same
// program of it, and the compiler the same declarations of a file in JavaScript. esbuild drops types, so every told line is also looked at by itself: one that does not look like a
// comment is counted. The files of each commit are then judged together, as a filter does, and must have the same
// verdicts. It reads the repository only, and prints numbers, and the ids of contents that are wrong.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';
import type * as Esbuild from 'esbuild';
import { createSideReader } from '@plumbline/core/src/features/pull-request/diff/lib/comments/contents/createSideReader';
import { createCommentJudge } from '@plumbline/core/src/features/pull-request/diff/lib/comments/createCommentJudge';
import { createCompilerThread } from '@plumbline/core/src/features/pull-request/diff/lib/comments/thread/createCompilerThread';
import type {
  CommentJudge,
  CommentVerdict,
} from '@plumbline/core/src/features/pull-request/diff/types/commentVerdict';
import type { ChangedFile } from '@plumbline/core/src/features/pull-request/diff/types/pullDiff';
import { createGitRunner } from '@plumbline/core/tools/git';
import { declarationsOf } from './declarationsOf';
import { looksLikeComment } from './looksLikeComment';

/** Loaded while it runs, since it cannot be part of a file that it makes itself. */
const { buildSync, transformSync }: typeof Esbuild = createRequire(
  path.resolve('package.json'),
)('esbuild');

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const root = path.resolve(option('folder', '.'));
const most = Number(option('changes', '600'));
const commits = Number(option('commits', '4000'));
const endings = option('endings', '.ts,.tsx,.js,.jsx,.mjs').split(',');
if (
  !fs.existsSync(path.join(root, '.git')) ||
  !(most >= 1) ||
  !(commits >= 1)
) {
  throw new Error(
    '--folder is a repository, and --changes and --commits are 1 or more',
  );
}

const runner = createGitRunner({
  environment: process.env,
  processorCount: 4,
});
const gitDir = path.join(root, '.git');
const wt = { root, gitDir, commonDir: gitDir, partialClone: false };
const { signal } = new AbortController();

/** A changed file and the commit that changed it. */
interface Found {
  readonly file: ChangedFile;
  readonly commit: string;
}

const COMMIT = /^\s*([0-9a-f]{40,64})$/;

/** Lists the newest changed files, each pair of contents once. */
async function changedFiles(): Promise<Found[]> {
  const read = await runner.run(wt, [
    ...['log', '--no-merges', '--diff-filter=M', '--raw', '--no-abbrev'],
    ...['--no-renames', '-z', '--format=%H', `-${commits}`],
  ]);
  if (!read.ok) {
    throw new Error(read.error.kind);
  }
  const words = Buffer.from(read.value).toString().split('\0');
  const found = new Map<string, Found>();
  let commit = '';
  for (let at = 0; at + 1 < words.length && found.size < most;) {
    const [, id] = COMMIT.exec(words[at]!) ?? [];
    if (id !== undefined) {
      commit = id;
      at += 1;
      continue;
    }
    const [oldMode = '', newMode = '', oldId = '', newId = ''] = words[
      at
    ]!.replace(/^\s*:/, '').split(' ');
    const name = words[at + 1]!;
    at += 2;
    if (!endings.includes(path.extname(name))) {
      continue;
    }
    const file: ChangedFile = {
      ...{ status: 'modified', path: name },
      ...{ oldMode, newMode, oldId, newId },
      // Without counts it would pass for a binary file.
      ...{ additions: 1, deletions: 1 },
    };
    found.set(`${oldId} ${newId}`, { file, commit });
  }
  if (found.size === 0) {
    throw new Error('no such changes');
  }
  return [...found.values()];
}

/**
 * Judges the files of each commit once more, all of them together as a filter does.
 * @returns The files that then have another verdict than alone.
 */
async function judgedOtherwise(
  judge: CommentJudge,
  alone: ReadonlyMap<Found, CommentVerdict>,
): Promise<Found[]> {
  const byCommit = Map.groupBy(alone.keys(), ({ commit }) => commit);
  const others: Found[] = [];
  for (const [commit, found] of byCommit) {
    const span = { base: `${commit}^`, head: commit };
    const files = found.map(({ file }) => file);
    const together = await judge.judgeAll(wt, span, files, signal);
    others.push(
      ...found.filter(
        (one, at) =>
          JSON.stringify(together[at]) !== JSON.stringify(alone.get(one)),
      ),
    );
  }
  return others;
}

/** How esbuild reads each language. JavaScript with JSX in it often has the plain ending. */
const LOADERS = [
  [/\.tsx$/, 'tsx'],
  [/\.[mc]?jsx?$/, 'jsx'],
] as const;

/** Gives the program without what does not run; nothing for a text that esbuild refuses. */
function programOf(name: string, text: string): string | undefined {
  const loader = LOADERS.find(([ending]) => ending.test(name))?.[1] ?? 'ts';
  try {
    return transformSync(text, {
      ...{ loader, jsx: 'preserve', target: 'esnext', logLevel: 'silent' },
      ...{ minifyWhitespace: true, legalComments: 'none' },
    }).code;
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  // The thread of the compiler does not keep a program alive that waits for it.
  const stays = setInterval(() => undefined, 60_000);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-comments-'));
  const thread = path.join(folder, 'comments.js');
  buildSync({
    entryPoints: [
      '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/thread',
    ],
    ...{ bundle: true, minify: true, platform: 'node', outfile: thread },
  });
  const compiler = createCompilerThread(thread);
  const judge = createCommentJudge(runner, compiler);
  const alone = new Map<Found, CommentVerdict>();
  const count: Record<string, number> = {};
  const add = (name: string, by = 1) => (count[name] = (count[name] ?? 0) + by);
  const wrong: string[] = [];
  const times: number[] = [];
  try {
    for (const found of await changedFiles()) {
      const { file } = found;
      const { path: name, oldId, newId } = file;
      const begun = performance.now();
      const verdict = await judge.judge(wt, file, signal);
      times.push(performance.now() - begun);
      alone.set(found, verdict);
      add(`files${path.extname(name)}`);
      if (verdict.kind === 'not-judged') {
        add(`not judged: ${verdict.why}`);
        continue;
      }
      const options = { signal, background: true };
      const sides = await createSideReader(
        runner,
        wt,
        file,
        options,
      ).comparison();
      if (typeof sides === 'string') {
        throw new Error(sides);
      }
      const { base, head, changes } = sides;
      const [old, present] = [base, head].map(({ text }) => text.split('\n'));
      const told = verdict.changes;
      add('changes', changes.length);
      add('told changes', told.length);
      add('files of comments alone', verdict.isCommentsOnly ? 1 : 0);
      const patched = [...old!];
      // From the end, so that the numbers of the lines before stay.
      for (const { base: from, head: to } of [...told].reverse()) {
        const lines = present!.slice(to.start, to.end);
        patched.splice(from.start, from.end - from.start, ...lines);
      }
      const program = programOf(name, base.text);
      if (told.length > 0) {
        add(program === undefined ? 'refused by esbuild' : 'checked again');
        if (program !== programOf(name, patched.join('\n'))) {
          wrong.push(`${oldId} ${newId} another program`);
        }
        if (/\.[mc]?jsx?$/.test(name)) {
          const declared = declarationsOf(name, base.text);
          add(declared === '' ? 'without declarations' : 'types checked again');
          if (declared !== declarationsOf(name, patched.join('\n'))) {
            wrong.push(`${oldId} ${newId} other types`);
          }
        }
      }
      for (const [text, ranges] of [
        [base.text, told.map((one) => one.base)],
        [head.text, told.map((one) => one.head)],
      ] as const) {
        const lines = looksLikeComment(text);
        for (const { start, end } of ranges) {
          add('told lines', end - start);
          const odd = lines.slice(start, end).filter((one) => !one).length;
          if (odd > 0) {
            wrong.push(`${oldId} ${newId} line ${start + 1} looks like code`);
          }
        }
      }
    }
    // One that knows none of the verdicts yet.
    const others = await judgedOtherwise(
      createCommentJudge(runner, compiler),
      alone,
    );
    wrong.push(
      ...others.map(
        ({ file: { newId, oldId } }) => `${oldId} ${newId} otherwise together`,
      ),
    );
    times.sort((one, other) => one - other);
    const at = (part: number) =>
      Math.round(times[Math.floor((times.length - 1) * part)] ?? 0);
    console.log(count);
    console.log(
      `ms for a file: ${at(0.5)} median, ${at(0.95)} p95, ${at(1)} most`,
    );
    wrong.slice(0, 20).forEach((one) => console.log(one));
    console.log(
      wrong.length === 0 ? 'COMMENTS_RIGHT' : `WRONG ${wrong.length}`,
    );
    process.exitCode = wrong.length === 0 ? 0 : 1;
  } finally {
    clearInterval(stays);
    judge.dispose();
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
