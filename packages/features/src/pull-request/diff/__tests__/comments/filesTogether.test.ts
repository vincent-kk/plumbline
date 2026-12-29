// filid:contract AC-pr-diff-files-together
import * as fs from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import { countingRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readChanges } from '../../lib/changes/readChanges';
import { createGitReading } from '../../lib/comments/contents/createGitReading';
import type { PortionLimits } from '../../lib/comments/contents/cutPortions';
import { readTogether } from '../../lib/comments/contents/readTogether';
import { createCommentJudge } from '../../lib/comments/createCommentJudge';
import { createCompilerThread } from '../../lib/comments/thread/createCompilerThread';
import type { CommentVerdict } from '../../types/commentVerdict';
import type { CompilerThread } from '../../types/compilerThread';
import type { ChangedFile } from '../../types/pullDiff';
import { bundledThread } from '../helpers/bundledThread';

/** A name that is a pattern to git. */
const OPEN_NAME = oddName('열린 문 [a]*.ts');

const never = new AbortController().signal;
/** A verdict without its function, which is another one each time. */
const plain = (verdict: CommentVerdict | undefined) => JSON.stringify(verdict);

describe('files that are judged together', () => {
  let bundle: ReturnType<typeof bundledThread>;
  let thread: CompilerThread;
  let repository: TestRepository;
  let counted: ReturnType<typeof countingRunner>;
  beforeAll(() => {
    bundle = bundledThread();
    thread = createCompilerThread(bundle.file);
  });
  afterAll(() => {
    thread.dispose();
    bundle.dispose();
  });
  beforeEach(() => {
    repository = TestRepository.create();
    counted = countingRunner();
  });
  afterEach(() => repository.dispose());
  const judge = () => createCommentJudge(counted.runner, thread);
  const changed = async (
    before: Record<string, string>,
    after: Record<string, string>,
    change: () => void = () => undefined,
  ) => {
    Object.entries(before).forEach((one) => repository.write(...one));
    const base = repository.commit('Before');
    Object.entries(after).forEach((one) => repository.write(...one));
    change();
    const head = repository.commit('After');
    const read = await readChanges(
      ...([counted.runner, repository.worktree(), { base, head }] as const),
    );
    counted.calls.length = 0;
    return { files: read.ok ? read.value : [], span: { base, head } };
  };
  /** Judges them each alone and all together, by judges that know nothing of each other. */
  const both = async ({ files, span }: Awaited<ReturnType<typeof changed>>) => {
    const wt = repository.worktree();
    const alone: CommentVerdict[] = [];
    for (const file of files) {
      alone.push(await judge().judge(wt, file, never));
    }
    counted.calls.length = 0;
    const together = await judge().judgeAll(wt, span, files, never);
    return { alone: alone.map(plain), together: together.map(plain) };
  };
  const many = (count: number, text: (at: number) => string) =>
    Object.fromEntries(
      Array.from({ length: count }, (_, at) => [`${at}.ts`, text(at)]),
    );

  it('have the answers that each has alone, whatever is in them', async () => {
    const code = 'f(1);\n'.repeat(20);
    const twice = ['// a\nf();\n', '// b\nf();\n'] as const;
    const found = await changed(
      {
        'words.ts': '// a\nf();\n',
        'code.ts': '// a\nf(1);\n',
        'same as words.ts': twice[0],
        'and again.tsx': twice[0],
        [OPEN_NAME]: '// a\n',
        'ends.ts': '// a\r\nf();\n// b',
        'like a diff.ts':
          '`\ndiff --git a/x b/x\nindex 1..2\n@@ -1 +1 @@`;\n// a\n',
        'lone return.ts': '// a\rdiff --git a/y b/y\r@@ -1 +1 @@\nf();\n',
        'binary.ts': 'a\0',
        'late.ts': `${'f();\n'.repeat(3000)}'\0'; // a\n`,
        'wrong.ts': 'f(;\n',
        'large.ts': '// a\n',
        'old.ts': `${code}// a\n`,
        'mode.ts': `${code}// c\n`,
        'gone.ts': '// a\n',
        'a.py': '# a\n',
      },
      {
        'words.ts': '// b\nf();\n',
        'code.ts': '// b\nf(2);\n',
        'same as words.ts': twice[1],
        'and again.tsx': twice[1],
        [OPEN_NAME]: '// b\n',
        'ends.ts': '// c\r\nf();\n// d',
        'like a diff.ts':
          '`\ndiff --git a/x b/x\nindex 1..2\n@@ -1 +1 @@`;\n// b\n',
        'lone return.ts': '// b\rdiff --git a/y b/y\r@@ -1 +1 @@\nf();\n',
        'binary.ts': 'b\0',
        'late.ts': `${'f();\n'.repeat(3000)}'\0'; // b\n`,
        'wrong.ts': 'f(;;\n',
        'large.ts': `// ${'a'.repeat(1024 * 1024)}\n`,
        'new.ts': `${code}// b\n`,
        'mode.ts': `${code}// d\n`,
        'added.ts': '// a\n',
        'a.py': '# b\n',
      },
      () => {
        fs.rmSync(`${repository.root}/old.ts`);
        fs.rmSync(`${repository.root}/gone.ts`);
        repository.makeExecutable('mode.ts');
      },
    );
    expect(found.files.map(({ status }) => status)).toContain('renamed');
    const { alone, together } = await both(found);
    expect(together).toEqual(alone);
    expect(new Set(alone.map((one) => one.slice(0, 60))).size).toBeGreaterThan(
      5,
    );
  });

  it('have them whatever the attributes and settings of the user say', async () => {
    repository.write(
      '.gitattributes',
      ['a.ts binary', 'b.ts diff', 'c.ts diff=own', 'd.ts -text', ''].join(
        '\n',
      ),
    );
    const own = `${repository.root}/ran`;
    for (const [name, value] of [
      ['diff.own.command', `touch '${own}'; true`],
      ['diff.own.textconv', `touch '${own}'; cat`],
      ['diff.own.binary', 'false'],
      ['diff.own.algorithm', 'patience'],
      ['diff.suppressBlankEmpty', 'true'],
      ['diff.renames', 'false'],
      ['diff.context', '0'],
      ['diff.noprefix', 'true'],
      ['core.quotePath', 'true'],
    ] as const) {
      repository.run(['config', name, value]);
    }
    const names = ['a.ts', 'b.ts', 'c.ts', 'd.ts'];
    const all = (text: string) =>
      Object.fromEntries(names.map((name) => [name, `// ${name}\n${text}`]));
    const found = await changed(
      { ...all('\n// a\nf();\0\n'), 'e.ts': '\n// a\n\nf();\n' },
      { ...all('\n// b\nf();\0\n'), 'e.ts': '\n// b\n\nf();\n' },
    );
    const { alone, together } = await both(found);
    expect(together).toEqual(alone);
    const texts = await changed(all('// a\nf();\n'), all('// b\nf();\n'));
    const read = await both(texts);
    expect(read.together).toEqual(read.alone);
    expect(read.together).toHaveLength(4);
    expect(read.together.every((one) => one.includes('"start":1'))).toBe(true);
    expect(fs.existsSync(own)).toBe(false);
  });

  it('are let go once they are judged, also while their verdicts are in use', async () => {
    setFlagsFromString('--expose-gc');
    const collect = runInNewContext('gc') as () => void;
    const { files, span } = await changed(
      many(3, (at) => `// a\nf(${at});\n`),
      many(3, (at) => `// b\nf(${at});\n`),
    );
    const read: WeakRef<object>[] = [];
    const one = createCommentJudge(counted.runner, {
      ...thread,
      ask: async (question) => {
        if (question.kind === 'judge') {
          const { base, head } = question.comparison;
          read.push(
            ...[question.comparison, base, head].map((it) => new WeakRef(it)),
          );
        }
        return { kind: 'judged', changes: [], isCommentsOnly: true };
      },
    });
    const wt = repository.worktree();
    const verdicts = await one.judgeAll(wt, span, files, never);
    // What a reference was made of or asked for stays until the present turn is over.
    await new Promise((done) => setImmediate(done));
    collect();
    expect(read).toHaveLength(9);
    expect(read.filter((it) => it.deref() !== undefined)).toEqual([]);
    const isHead = (text: string) =>
      verdicts.map((it) => it.kind === 'judged' && it.isHead(text));
    expect(isHead('// b\nf(1);\n')).toEqual([false, true, false]);
  });

  it('are read by a few calls of git, and by none when they are known', async () => {
    const { files, span } = await changed(
      many(250, (at) => `// a\nf(${at});\n`),
      many(250, (at) => `// b\nf(${at});\n`),
    );
    const one = judge();
    const wt = repository.worktree();
    const answers = await one.judgeAll(wt, span, files, never);
    expect(answers).toHaveLength(250);
    expect(answers.every((each) => 'isCommentsOnly' in each)).toBe(true);
    // The sizes, and three portions.
    expect(counted.calls).toHaveLength(4);
    counted.calls.length = 0;
    expect(await one.judgeAll(wt, span, files, never)).toHaveLength(250);
    expect(await one.judge(wt, files[0]!, never)).toEqual(answers[0]);
    expect(counted.calls).toEqual([]);
  });

  it('need no call of their own when they were renamed or are not in the worktree', async () => {
    const code = 'f(1);\n'.repeat(20);
    const { files, span } = await changed(
      { 'old.ts': `${code}// a\n`, '-p.ts': '// a\n' },
      { 'new.ts': `${code}// b\n`, '-p.ts': '// b\n' },
      () => fs.rmSync(`${repository.root}/old.ts`),
    );
    expect(files.map(({ status }) => status)).toContain('renamed');
    repository.run(['rm', '-q', '--', '-p.ts', 'new.ts']);
    await judge().judgeAll(repository.worktree(), span, files, never);
    expect(counted.calls).toHaveLength(2);
  });

  it('need no call at all without two contents that the compiler can read', async () => {
    const { files, span } = await changed(
      { 'a.py': '# a\n', 'gone.ts': '// gone\n' },
      { 'a.py': '# b\n', 'added.ts': 'f();\n' },
      () => fs.rmSync(`${repository.root}/gone.ts`),
    );
    const wt = repository.worktree();
    expect(await judge().judgeAll(wt, span, files, never)).toHaveLength(3);
    expect(counted.calls).toEqual([]);
  });

  it('are cut where a portion would have too many files, bytes or letters', async () => {
    const { files, span } = await changed(
      many(5, () => '// a\n'),
      many(5, () => '// bcd\n'),
    );
    const cut = async (limits: Partial<PortionLimits>) => {
      const read = createGitReading(counted.runner, repository.worktree(), {
        ...{ signal: never, background: true },
      });
      const most = { files: 9, bytes: 999, pathLetters: 999, ...limits };
      const sizes: number[] = [];
      for await (const portion of readTogether(read, span, files, most)) {
        sizes.push(portion.size);
      }
      return sizes;
    };
    expect(await cut({})).toEqual([5]);
    expect(await cut({ files: 2 })).toEqual([2, 2, 1]);
    // Each has 5 and 7 bytes, and 4 letters.
    expect(await cut({ bytes: 24 })).toEqual([2, 2, 1]);
    expect(await cut({ bytes: 23 })).toEqual([1, 1, 1, 1, 1]);
    expect(await cut({ pathLetters: 12 })).toEqual([3, 2]);
    expect(await cut({ pathLetters: 1 })).toEqual([1, 1, 1, 1, 1]);
  });

  it('are read alone where git gives no text for all of them, or fails', async () => {
    repository.write('.gitattributes', '1.ts binary\n');
    const { files, span } = await changed(
      many(3, () => '// a\n'),
      many(3, (at) => `// b${at}\n`),
    );
    const wt = repository.worktree();
    await judge().judgeAll(wt, span, files, never);
    // The sizes and the portion, and both of the one file.
    expect(counted.calls).toHaveLength(4);
    counted.calls.length = 0;
    const nowhere = { ...span, base: 'f'.repeat(40) };
    const answers = await judge().judgeAll(wt, nowhere, files, never);
    expect(answers.map(({ kind }) => kind)).toEqual(
      Array.from({ length: 3 }, () => 'judged'),
    );
    expect(counted.calls).toHaveLength(8);
  });

  it('end between two portions when nobody waits any more', async () => {
    const { files, span } = await changed(
      many(250, (at) => `// a\nf(${at});\n`),
      many(250, (at) => `// b\nf(${at});\n`),
    );
    const ends = new AbortController();
    const { runner } = counted;
    const ending = createCommentJudge(
      {
        run: async (...asked) => {
          const read = await runner.run(...asked);
          if (counted.calls.length === 2) {
            ends.abort();
          }
          return read;
        },
      },
      thread,
    );
    const answers = await ending.judgeAll(
      ...([repository.worktree(), span, files, ends.signal] as const),
    );
    expect(new Set(answers.map(plain))).toEqual(
      new Set([plain({ kind: 'not-judged', why: 'unread' })]),
    );
    expect(counted.calls).toHaveLength(2);
  });

  it('let another call of git and the file of the user go between', async () => {
    const { files, span } = await changed(
      many(250, (at) => `// a\nf(${at});\n`),
      many(250, (at) => `// b\nf(${at});\n`),
    );
    let asked = 0;
    let mostAsked = 0;
    const one = createCommentJudge(counted.runner, {
      ...thread,
      ask: (question) => {
        asked += 1;
        mostAsked = Math.max(mostAsked, asked);
        return thread.ask(question).finally(() => (asked -= 1));
      },
    });
    const wt = repository.worktree();
    let most = 0;
    const watch = setInterval(() => (most = Math.max(most, counted.running())));
    const order: string[] = [];
    const last: ChangedFile = files.at(-1)!;
    await Promise.all([
      one.judgeAll(wt, span, files, never).then(() => order.push('all')),
      one.judge(wt, last, never).then(() => order.push('user')),
    ]);
    clearInterval(watch);
    expect(order).toEqual(['user', 'all']);
    // One of the filter, and the one of the user.
    expect(most).toBeLessThanOrEqual(2);
    // The user waits behind four questions to the compiler, and not behind a portion.
    expect(mostAsked).toBeLessThanOrEqual(5);
  });
});
