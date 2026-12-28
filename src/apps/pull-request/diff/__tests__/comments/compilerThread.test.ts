// filid:contract AC-pr-diff-compiler-thread
import * as fs from 'node:fs';
import { buildSync } from 'esbuild';
import { version } from 'typescript';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCompilerThread } from '../../lib/comments/thread/createCompilerThread';
import type {
  CompilerQuestion,
  CompilerThread,
} from '../../types/compilerThread';
import { threadFiles } from '../helpers/threadFile';

const LIMITS = {
  idleMs: 60_000,
  answerMs: 600_000,
  failures: 3,
  memoryMb: 64,
  youngMemoryMb: 16,
};
const ask = (text: string): CompilerQuestion => ({
  kind: 'strip',
  base: { name: 'a.ts', text },
  head: { name: 'a.ts', text: '' },
});
/** What is told of a text at which the thread ended. */
const UNREADABLE = 'cannot be read';
/** Answers with the text and with a number of its own. */
const ECHO =
  "tell({ kind: 'stripped', base: question.base.text, head: String(started) });";

describe('the thread of the compiler', () => {
  let files: ReturnType<typeof threadFiles>;
  let made: CompilerThread[];
  beforeEach(() => {
    files = threadFiles();
    made = [];
  });
  afterEach(() => {
    made.forEach((one) => one.dispose());
    files.dispose();
  });
  /** @param answerMs - How long the first questions may take; those after them have no limit that matters. */
  const create = (body: string, limits = {}, answerMs: number[] = []) => {
    const file = files.write('thread.js', body);
    const thread = createCompilerThread(file, {
      ...{ ...LIMITS, ...limits },
      get answerMs() {
        return answerMs.shift() ?? LIMITS.answerMs;
      },
    });
    made.push(thread);
    return async (text: string) => {
      const answer = await thread.ask(ask(text));
      return answer?.kind === 'stripped'
        ? answer
        : answer && { base: UNREADABLE, head: '' };
    };
  };

  it('answers each question with its own answer, and starts once', async () => {
    const tell = create(ECHO);
    const answers = await Promise.all(['a', 'b', 'c'].map(tell));
    expect(answers.map((one) => one?.base)).toEqual(['a', 'b', 'c']);
    expect(new Set(answers.map((one) => one?.head)).size).toBe(1);
  });

  it('ends after a while without a question, and starts again', async () => {
    const tell = create(ECHO, { idleMs: 50 });
    const first = await tell('a');
    await new Promise((resolve) => setTimeout(resolve, 300));
    const second = await tell('b');
    expect(second?.base).toBe('b');
    expect(second?.head).not.toBe(first?.head);
  });

  it('leaves no question open when no thread can be started', async () => {
    // Node starts none for such a path, and throws at once as it does without memory for one.
    const thread = createCompilerThread('thread.js', LIMITS);
    made.push(thread);
    const answers = ['a', 'b'].map((text) => thread.ask(ask(text)));
    expect(await Promise.all(answers)).toEqual([undefined, undefined]);
    expect(await thread.ask(ask('c'))).toBeUndefined();
  });

  it.each([
    ['throws', "throw new Error('no');"],
    ['ends', 'process.exit(0);'],
    [
      'takes all memory',
      'const all = []; for (;;) all.push(new Array(1e5).fill(all));',
    ],
    ['never answers', 'for (;;);'],
  ])(
    'tells that a text at which it %s cannot be read, and answers the next',
    async (_, body) => {
      const tell = create(
        `if (question.base.text === 'bad') { ${body} } ${ECHO}`,
        // Only one that never answers is known by the time it takes. The next one has all the time that it needs.
        {},
        body.startsWith('for') ? [1500] : [],
      );
      const answers = await Promise.all(['bad', 'b'].map(tell));
      expect(answers.map((one) => one?.base)).toEqual([UNREADABLE, 'b']);
    },
    180_000,
  );

  it('is not started any more once it failed too often', async () => {
    const bad = "if (question.base.text === 'bad') throw new Error('no');";
    const tell = create(bad + ECHO, { failures: 2 });
    expect((await tell('bad'))?.base).toBe(UNREADABLE);
    expect((await tell('a'))?.base).toBe('a');
    expect((await tell('bad'))?.base).toBe(UNREADABLE);
    expect(await tell('a')).toBeUndefined();
  });

  it('answers although its file is not there', async () => {
    const thread = createCompilerThread(`${files.folder}/none.js`, LIMITS);
    made.push(thread);
    expect(await thread.ask(ask('a'))).toMatchObject({ kind: 'not-judged' });
  });

  it('gives nothing to those that wait when it is disposed, nor later', async () => {
    const file = files.write('thread.js', 'for (;;);');
    const thread = createCompilerThread(file, LIMITS);
    const all = [thread.ask(ask('a')), thread.ask(ask('b'))];
    thread.dispose();
    expect(await Promise.all(all)).toEqual([undefined, undefined]);
    const other = createCompilerThread(files.write('echo.js', ECHO), LIMITS);
    other.dispose();
    expect(await other.ask(ask('c'))).toBeUndefined();
  });

  it('has the compiler in a file of its own, which NOTICE.md tells', () => {
    const inputsOf = (entry: string) =>
      Object.keys(
        buildSync({
          ...{ entryPoints: [entry], bundle: true, platform: 'node' },
          ...{ external: ['vscode'], write: false, metafile: true },
          outdir: files.folder,
        }).metafile.inputs,
      ).filter((name) => name.includes('node_modules/typescript/'));
    expect(inputsOf('src/extension/index.ts')).toEqual([]);
    const thread = 'src/apps/pull-request/diff/lib/comments/compiler/thread.ts';
    expect(inputsOf(thread)).toHaveLength(1);
    const notice = fs.readFileSync('NOTICE.md', 'utf8');
    expect(notice).toContain(
      `Version: ${version}, from the package \`typescript\``,
    );
  });
});
