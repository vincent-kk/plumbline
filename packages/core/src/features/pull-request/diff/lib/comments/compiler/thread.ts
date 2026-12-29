/**
 * Started by `lib/comments/thread/createCompilerThread.ts` as a worker thread, from the file of its own that
 * `esbuild.mjs` makes of it. No other product code imports it: it brings in the compiler, which the file of the
 * extension must not hold.
 */
import { parentPort } from 'node:worker_threads';
import type {
  CompilerAnswer,
  CompilerQuestion,
} from '#core/features/pull-request/diff/types/compilerThread';
import { answerQuestion } from './answerQuestion';

parentPort?.on('message', (question: CompilerQuestion) => {
  let answer: CompilerAnswer;
  try {
    answer = answerQuestion(question);
  } catch {
    // A file with thousands of brackets in one another is too deep for the compiler.
    answer = { kind: 'not-judged', why: 'syntax' };
  }
  parentPort?.postMessage(answer);
});
