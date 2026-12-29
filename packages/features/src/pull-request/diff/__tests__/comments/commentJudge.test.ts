// filid:contract AC-pr-diff-comment-judge
import * as fs from 'node:fs';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { countingRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { readChanges } from '../../lib/changes/readChanges';
import { createCommentJudge } from '../../lib/comments/createCommentJudge';
import { createCompilerThread } from '../../lib/comments/thread/createCompilerThread';
import type { CommentSyntax } from '../../types/commentSyntax';
import type { CommentJudge } from '../../types/commentVerdict';
import type { CompilerThread } from '../../types/compilerThread';
import { bundledThread } from '../helpers/bundledThread';
import { syntaxFor } from '../helpers/defaultSyntax';

const NONE = { kind: 'judged', changes: [], isCommentsOnly: false };
const never = new AbortController().signal;

describe('the judge of comments', () => {
  let bundle: ReturnType<typeof bundledThread>;
  let thread: CompilerThread;
  let repository: TestRepository;
  let judge: CommentJudge;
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
    judge = createCommentJudge(counted.runner, thread);
  });
  afterEach(() => repository.dispose());
  const wt = () => repository.worktree();
  /** Commits the files before and after, and gives what a diff tells of each. */
  const changed = async (
    before: Record<string, string>,
    change: () => void,
  ) => {
    repository.write('other', '1');
    Object.entries(before).forEach((one) => repository.write(...one));
    const base = repository.commit('Before');
    change();
    const head = repository.commit('After');
    const read = await readChanges(counted.runner, wt(), { base, head });
    counted.calls.length = 0;
    return read.ok ? read.value : [];
  };
  const one = async (name: string, before: string, after: string) => {
    const files = await changed({ [name]: before }, () =>
      repository.write(name, after),
    );
    return files[0]!;
  };
  const ask = (file: Parameters<CommentJudge['judge']>[1]) =>
    judge.judge(wt(), file, never);

  it('tells the lines of the comments of a file, whatever its attributes and ends of lines', async () => {
    repository.run(['config', 'diff.suppressBlankEmpty', 'true']);
    repository.run(['config', 'diff.context', '0']);
    const file = await one(
      'a.ts',
      'f(1);\r\n\n// a\ng();\n\n/* b */',
      'f(2);\r\n\n// c\n// d\ng();\n\n/* e */',
    );
    expect(await ask(file)).toMatchObject({
      kind: 'judged',
      changes: [
        { base: { start: 2, end: 3 }, head: { start: 2, end: 4 } },
        { base: { start: 5, end: 6 }, head: { start: 6, end: 7 } },
      ],
      isCommentsOnly: false,
    });
  });

  it('knows the new text again as VS Code has it, and no other', async () => {
    const start = String.fromCharCode(0xfeff);
    const file = await one('a.ts', '// a\n', start + '// b\r\nf();\n');
    const verdict = await ask(file);
    const isHead = (text: string) =>
      verdict.kind === 'judged' && verdict.isHead(text);
    const same = ['// b\nf();\n', '// b\r\nf();\r\n'];
    expect(same.map(isHead)).toEqual([true, true]);
    const others = [
      '// a\n',
      '// b\nf();',
      '// b\n\nf();\n',
      '// b f();\n',
      '',
    ];
    expect(others.filter(isHead)).toEqual([]);
  });

  it('gives a file that is asked for again without git', async () => {
    const file = await one('a.ts', '// a\n', '// b\n');
    const first = await ask(file);
    expect(first).toMatchObject({ isCommentsOnly: true });
    expect(counted.calls).toHaveLength(2);
    expect(await ask(file)).toEqual(first);
    expect(counted.calls).toHaveLength(2);
  });

  it('reads nothing of a file in another language, or that is a link', async () => {
    const files = await changed({ 'a.py': '# a\n', 'b.ts': 'f();\n' }, () => {
      repository.write('a.py', '# b\n');
      fs.rmSync(`${repository.root}/b.ts`);
      fs.symlinkSync('a.py', `${repository.root}/b.ts`);
    });
    expect(files).toHaveLength(2);
    for (const file of files) {
      const none = { kind: 'not-judged', why: 'language' };
      expect(await ask(file)).toEqual(none);
      expect(await judge.withoutComments(wt(), file, never)).toEqual(none);
    }
    expect(counted.calls).toEqual([]);
  });

  it('finds nothing in a file that was added or deleted, or whose mode alone changed', async () => {
    const files = await changed({ 'a.ts': '// a\n', 'c.ts': '// c\n' }, () => {
      fs.rmSync(`${repository.root}/a.ts`);
      repository.write('b.ts', '// b, which is no other file\n');
      repository.makeExecutable('c.ts');
    });
    expect(files.map(({ status }) => status)).toEqual([
      ...['deleted', 'added', 'modified'],
    ]);
    for (const file of files) {
      expect(await ask(file), file.path).toMatchObject(NONE);
    }
    expect(counted.calls).toEqual([]);
  });

  it('tells the lines of a file with another name or mode, which is more than its comments', async () => {
    const code = 'f(<p>// a</p>);\n'.repeat(20);
    const files = await changed(
      { 'a.tsx': `${code}// a\n`, 'c.tsx': `${code}// c\n` },
      () => {
        fs.rmSync(`${repository.root}/a.tsx`);
        repository.write('b.tsx', `${code}// b\n`);
        repository.write('c.tsx', `${code}// d\n`);
        repository.makeExecutable('c.tsx');
      },
    );
    expect(files.map(({ status }) => status)).toEqual(['renamed', 'modified']);
    const lines = { start: 20, end: 21 };
    const changes = [{ base: lines, head: lines }];
    for (const file of files) {
      expect(await ask(file)).toMatchObject({
        ...{ kind: 'judged', changes, isCommentsOnly: false },
      });
    }
  });

  it('never says of a file that its owner calls binary that only its comments differ', async () => {
    repository.write('.gitattributes', '*.ts binary\n');
    const file = await one('a.ts', '// a\n', '// b\n');
    expect(file.additions).toBeUndefined();
    expect(await ask(file)).toMatchObject({
      changes: [{ head: { start: 0, end: 1 } }],
      isCommentsOnly: false,
    });
  });

  it('does not judge what is too large, binary, wrong or gone', async () => {
    const large = `// ${'a'.repeat(1024 * 1024)}\n`;
    const files = await changed(
      { 'a.ts': '// a\n', 'b.ts': 'a\0', 'c.ts': 'f(;\n', 'd.ts': '// d\n' },
      () => {
        repository.write('a.ts', large);
        repository.write('b.ts', 'b\0');
        repository.write('c.ts', 'f(;;\n');
        repository.write('d.ts', '// e\n');
      },
    );
    const [a, b, c, d] = files;
    const gone = { ...d!, newId: 'f'.repeat(40) };
    const answers = await Promise.all([a!, b!, c!, gone].map(ask));
    expect(answers).toEqual(
      ['size', 'unread', 'syntax', 'unread'].map((why) => ({
        ...{ kind: 'not-judged', why },
      })),
    );
    // What could not be read is read again, and nothing else is.
    counted.calls.length = 0;
    await Promise.all([a!, c!, gone].map(ask));
    expect(counted.calls).toHaveLength(1);
  });

  it('answers one that waits although another cancelled, and forgets a cancelled answer', async () => {
    const file = await one('a.ts', '// a\n', '// b\n');
    const ends = new AbortController();
    const first = judge.judge(wt(), file, ends.signal);
    const second = ask(file);
    ends.abort();
    const unread = { kind: 'not-judged', why: 'unread' };
    expect(await first).toEqual(unread);
    expect(await second).toMatchObject({ isCommentsOnly: true });
    const other = await one('b.ts', '// a\n\n', '// b\n\n');
    expect(await judge.judge(wt(), other, AbortSignal.abort())).toEqual(unread);
    expect(await ask(other)).toMatchObject({ isCommentsOnly: true });
  });

  it('goes on after files that are too deep for the compiler', async () => {
    const deep = (word: string) =>
      `// ${word}\n${'('.repeat(20_000)}1${')'.repeat(20_000)};\n`;
    const none = { kind: 'not-judged', why: 'syntax' };
    // More of them than may end the thread.
    for (const word of ['a', 'b', 'c', 'd']) {
      const file = await one('a.ts', deep(word), deep(`${word}2`));
      expect(await ask(file)).toEqual(none);
      counted.calls.length = 0;
      expect(await ask(file)).toEqual(none);
      expect(counted.calls).toEqual([]);
    }
    const good = await one('b.ts', '// good\n', '// better\n');
    expect(await ask(good)).toMatchObject({ isCommentsOnly: true });
  });

  it('gives both texts without comments, and an empty one for a side without a file', async () => {
    const old = { 'a.ts': '// a\nf(); // b\n', 'c.ts': 'k();\n' };
    const files = await changed(old, () => {
      repository.write('a.ts', '/* c */\nf();\ng();\n');
      repository.write('b.ts', '// d\nh();\n');
      repository.write('c.ts', 'k();\nl();\n');
    });
    const texts = files.map((file) => judge.withoutComments(wt(), file, never));
    expect(await Promise.all(texts)).toEqual([
      {
        ...{ kind: 'stripped', base: 'f();\n', head: 'f();\ng();\n' },
        ...{ baseLines: [1], headLines: [1, 2], isWhole: false },
      },
      {
        ...{ kind: 'stripped', base: '', head: 'h();\n' },
        ...{ baseLines: [], headLines: [1], isWhole: false },
      },
      {
        ...{ kind: 'stripped', base: 'k();\n', head: 'k();\nl();\n' },
        ...{ baseLines: [0], headLines: [0, 1], isWhole: true },
      },
    ]);
  });

  it('gives no texts of a file with an error, nor of one that cannot be read', async () => {
    const file = await one('a.ts', 'f(;\n', 'f();\n');
    expect(await judge.withoutComments(wt(), file, never)).toEqual({
      ...{ kind: 'not-judged', why: 'syntax' },
    });
    const gone = { ...file, newId: 'f'.repeat(40) };
    expect(await judge.withoutComments(wt(), gone, never)).toEqual({
      ...{ kind: 'not-judged', why: 'unread' },
    });
  });

  it('judges another language by how its comments are written, and anew once that is changed', async () => {
    const file = await one('a.go', '// a\nf()\n', '// b\nf()\n');
    const other = { kind: 'not-judged', why: 'language' };
    expect(await ask(file)).toEqual(other);
    let languages: readonly CommentSyntax[] = [syntaxFor('Go')];
    const asked: string[] = [];
    const known = createCommentJudge(counted.runner, thread, ({ root }) => {
      asked.push(root);
      return languages;
    });
    const span = { base: 'HEAD~1', head: 'HEAD' };
    const all = async () =>
      (await known.judgeAll(wt(), span, [file], never))[0];
    const hidden = { kind: 'judged', isCommentsOnly: true };
    expect(await known.judge(wt(), file, never)).toMatchObject(hidden);
    expect(await all()).toMatchObject(hidden);
    expect(await known.withoutComments(wt(), file, never)).toEqual({
      ...{ kind: 'stripped', base: 'f()\n', head: 'f()\n', headLines: [1] },
      ...{ baseLines: [1], isWhole: false },
    });
    languages = [{ ...syntaxFor('Go'), keep: ['b'] }];
    const shown = { ...hidden, isCommentsOnly: false };
    expect(await known.judge(wt(), file, never)).toMatchObject(shown);
    expect(await all()).toMatchObject(shown);
    languages = [];
    expect(await known.judge(wt(), file, never)).toEqual(other);
    expect(new Set(asked)).toEqual(new Set([wt().root]));
  });

  it('has the compiler read its own languages, whatever is said of them', async () => {
    const file = await one('a.ts', 'f(`\n// a\n`);\n', 'f(`\n// b\n`);\n');
    const wrong = [{ endings: ['.ts'], line: ['//'] }];
    const told = createCommentJudge(counted.runner, thread, () => wrong);
    expect(await told.judge(wt(), file, never)).toMatchObject(NONE);
  });

  it('does not judge when the compiler gives nothing', async () => {
    const file = await one('a.ts', '// a\n', '// b\n');
    const none = { ask: async () => undefined, dispose: () => undefined };
    const broken = createCommentJudge(counted.runner, none);
    const unread = { kind: 'not-judged', why: 'unread' };
    expect(await broken.judge(wt(), file, never)).toEqual(unread);
    expect(await broken.withoutComments(wt(), file, never)).toEqual(unread);
  });
});
