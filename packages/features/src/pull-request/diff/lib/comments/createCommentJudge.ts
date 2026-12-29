import * as path from 'node:path';
import type { GitRunner } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import {
  BACKGROUND_JOBS,
  COMPILER_ENDINGS,
  PORTION_LIMITS,
  VERDICTS_MAX,
} from '../../constants/comments';
import type {
  CommentJudge,
  CommentVerdict,
  NotJudged,
  Unjudged,
} from '../../types/commentVerdict';
import type { CommentSyntax } from '../../types/commentSyntax';
import type { Comparison } from '../../types/comparison';
import type { CompilerThread } from '../../types/compilerThread';
import type { ChangedFile } from '../../types/pullDiff';
import type { SourceText } from '../../types/sourceText';
import { createGitReading } from './contents/createGitReading';
import { createSideReader } from './contents/createSideReader';
import { readTogether } from './contents/readTogether';
import { createSharedJobs } from './createSharedJobs';
import { markOfText } from './markOfText';
import { syntaxOf } from './syntaxOf';

/** What a side with a text of its own has, and what a side without a file. */
const READABLE_MODES: ReadonlySet<string> = new Set([
  '100644',
  '100755',
  '000000',
]);
const NOTHING_FOUND: CommentVerdict = {
  ...{ kind: 'judged', changes: [] },
  isCommentsOnly: false,
  // There is no line that a text would be needed for.
  isHead: () => false,
};
const notJudged = (why: Unjudged): NotJudged => ({ kind: 'not-judged', why });
/** Made out here, since a function made while a file is judged would keep both texts of it as long as the verdict. */
const isTextOf = (mark: string) => (text: string) => markOfText(text) === mark;

const isOfCompiler = (name: string) =>
  COMPILER_ENDINGS.has(path.posix.extname(name).toLowerCase());

/** Tells whether both sides can be read. */
const isReadable = (
  { path: name, oldPath = name, ...file }: ChangedFile,
  languages: readonly CommentSyntax[],
) =>
  [name, oldPath].every(
    (one) => isOfCompiler(one) || syntaxOf(languages, one) !== undefined,
  ) && [file.oldMode, file.newMode].every((mode) => READABLE_MODES.has(mode));

/** Puts how its comments are written beside a text that the compiler does not read. */
const withSyntax = (
  source: SourceText,
  languages: readonly CommentSyntax[],
): SourceText => {
  const syntax = isOfCompiler(source.name)
    ? undefined
    : syntaxOf(languages, source.name);
  return syntax === undefined ? source : { ...source, syntax };
};

/** Tells whether there are two contents that differ. */
const hasTwoContents = ({ oldId, newId, status }: ChangedFile) =>
  (status === 'modified' || status === 'renamed') && oldId !== newId;

/** Names what a verdict is about: the contents, their endings, and how their comments are written. */
const keyOf = (
  { path: name, oldPath = name, oldId, newId }: ChangedFile,
  languages: readonly CommentSyntax[],
) => {
  const names = [oldPath, name];
  const syntaxes = names.map(
    (one) => withSyntax({ name: one, text: '' }, languages).syntax,
  );
  return [
    ...[oldId, newId, ...names.map((one) => path.posix.extname(one))],
    // A mark, since thousands of keys are remembered.
    ...(syntaxes.some(Boolean) ? [markOfText(JSON.stringify(syntaxes))] : []),
  ].join(' ');
};

/**
 * Creates the judge. Its calls of git and of the thread begin with the first file.
 * @param languagesOf - Gives how the comments of the languages are written that the compiler does not read. It is asked
 *   at every call, so that a changed setting applies at once.
 */
export function createCommentJudge(
  runner: Pick<GitRunner, 'run'>,
  thread: CompilerThread,
  languagesOf: (wt: RepoWorktree) => readonly CommentSyntax[] = () => [],
): CommentJudge {
  /** Of the contents alone: the same two can be in a file that was renamed. */
  const verdicts = new Map<string, CommentVerdict>();
  const jobs = createSharedJobs<CommentVerdict>(BACKGROUND_JOBS);
  const remember = (key: string, verdict: CommentVerdict) => {
    // What could not be read can be read the next time.
    if (verdict.kind === 'not-judged' && verdict.why === 'unread') {
      return;
    }
    verdicts.set(key, verdict);
    const [oldest] = verdicts.keys();
    if (verdicts.size > VERDICTS_MAX && oldest !== undefined) {
      verdicts.delete(oldest);
    }
  };
  /**
   * Judges one file.
   * @param read - Its sides when they have been read already.
   * @param languages - Those of `languagesOf`.
   */
  const judgeOne = async (
    wt: RepoWorktree,
    file: ChangedFile,
    waiting: { readonly signal: AbortSignal; readonly isBackground: boolean },
    languages: readonly CommentSyntax[],
    read?: Comparison,
  ): Promise<CommentVerdict> => {
    if (!isReadable(file, languages)) {
      return notJudged('language');
    }
    if (!hasTwoContents(file)) {
      return NOTHING_FOUND;
    }
    const key = keyOf(file, languages);
    const work = async (ends: AbortSignal): Promise<CommentVerdict> => {
      const options = { signal: ends, background: waiting.isBackground };
      const comparison =
        read ??
        (await createSideReader(runner, wt, file, options).comparison());
      if (typeof comparison === 'string') {
        return notJudged(comparison);
      }
      const { base, changes, head } = comparison;
      const answer = await thread.ask({
        kind: 'judge',
        comparison: {
          base: withSyntax(base, languages),
          head: withSyntax(head, languages),
          changes,
        },
      });
      if (answer === undefined || answer.kind === 'stripped') {
        return notJudged('unread');
      }
      if (answer.kind === 'not-judged') {
        return answer;
      }
      return { ...answer, isHead: isTextOf(markOfText(comparison.head.text)) };
    };
    const found =
      verdicts.get(key) ??
      (await jobs.run(key, waiting, work)) ??
      notJudged('unread');
    remember(key, found);
    const isSameFile =
      file.status === 'modified' &&
      file.oldMode === file.newMode &&
      // Missing when the attributes of the user call it a binary file.
      file.additions !== undefined;
    return found.kind === 'judged' && !isSameFile
      ? { ...found, isCommentsOnly: false }
      : found;
  };
  return {
    judge: (wt, file, signal) =>
      judgeOne(wt, file, { signal, isBackground: false }, languagesOf(wt)),
    judgeAll: async (wt, span, files, signal) => {
      const waiting = { signal, isBackground: true };
      const languages = languagesOf(wt);
      const unknown = files.filter(
        (file) =>
          isReadable(file, languages) &&
          hasTwoContents(file) &&
          !verdicts.has(keyOf(file, languages)),
      );
      const options = { signal, background: true };
      const read = createGitReading(runner, wt, options);
      const portions = readTogether(read, span, unknown, PORTION_LIMITS);
      const found = new Map<ChangedFile, CommentVerdict>();
      for await (const portion of portions) {
        await Promise.all(
          Array.from(portion, async ([file, sides]) =>
            found.set(
              file,
              await judgeOne(wt, file, waiting, languages, sides),
            ),
          ),
        );
        if (signal.aborted) {
          break;
        }
      }
      return Promise.all(
        files.map(
          (file) => found.get(file) ?? judgeOne(wt, file, waiting, languages),
        ),
      );
    },
    withoutComments: async (wt, file, signal) => {
      const languages = languagesOf(wt);
      if (!isReadable(file, languages)) {
        return notJudged('language');
      }
      const options = { signal, background: false };
      const sides = await createSideReader(runner, wt, file, options).texts();
      if (typeof sides === 'string') {
        return notJudged(sides);
      }
      const [base, head] = [
        withSyntax(sides[0], languages),
        withSyntax(sides[1], languages),
      ];
      const answer = await thread.ask({ kind: 'strip', base, head });
      return answer === undefined || answer.kind === 'judged'
        ? notJudged('unread')
        : answer;
    },
    dispose: () => thread.dispose(),
  };
}
