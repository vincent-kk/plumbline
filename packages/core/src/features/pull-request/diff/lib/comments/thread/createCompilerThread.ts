import { Worker } from 'node:worker_threads';
import { THREAD_LIMITS } from '#core/features/pull-request/diff/constants/comments';
import type {
  CompilerAnswer,
  CompilerQuestion,
  CompilerThread,
} from '#core/features/pull-request/diff/types/compilerThread';

/** A question that is not answered yet. */
interface Waiting {
  readonly question: CompilerQuestion;
  readonly answer: (given?: CompilerAnswer) => void;
}

/**
 * Creates the thread of the compiler, which starts with the first question.
 * @param file - The absolute path of the file that `compiler/thread.ts` became.
 * @param limits - How long and how often; those of the product unless a test has its own.
 */
export function createCompilerThread(
  file: string,
  limits: Readonly<Record<keyof typeof THREAD_LIMITS, number>> = THREAD_LIMITS,
): CompilerThread {
  const waiting: Waiting[] = [];
  let worker: Worker | undefined;
  let asked: Waiting | undefined;
  let timer: NodeJS.Timeout | undefined;
  let failures = 0;
  let isDisposed = false;

  const wait = (ms: number, then: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(then, ms);
    timer.unref();
  };
  const end = () => {
    const ended = worker;
    worker = undefined;
    clearTimeout(timer);
    ended?.removeAllListeners();
    // One that dies while it is ended has nobody to tell.
    ended?.on('error', () => undefined);
    void ended?.terminate();
  };
  const settle = (given?: CompilerAnswer) => {
    const done = asked;
    asked = undefined;
    done?.answer(given);
    next();
  };
  const fail = () => {
    failures += 1;
    end();
    // It is remembered like an answer, so that the same file does not end the next thread too.
    settle({ kind: 'not-judged', why: 'syntax' });
  };
  const start = () => {
    const { memoryMb, youngMemoryMb } = limits;
    const started = new Worker(file, {
      resourceLimits: {
        maxOldGenerationSizeMb: memoryMb,
        maxYoungGenerationSizeMb: youngMemoryMb,
      },
    });
    started.on('message', settle).on('error', fail).on('exit', fail);
    // The extension host does not stay for it.
    started.unref();
    return started;
  };
  /** Node throws when the system has no thread to give. The next question tries again. */
  const tryStart = () => {
    try {
      return start();
    } catch {
      return undefined;
    }
  };
  const isOver = () => isDisposed || failures >= limits.failures;
  const next = () => {
    if (asked !== undefined) {
      return;
    }
    asked = waiting.shift();
    if (asked === undefined) {
      wait(limits.idleMs, end);
    } else {
      worker = isOver() ? undefined : (worker ?? tryStart());
      if (worker === undefined) {
        settle();
        return;
      }
      wait(limits.answerMs, fail);
      worker.postMessage(asked.question);
    }
  };
  return {
    ask: (question) =>
      new Promise((answer) => {
        waiting.push({ question, answer });
        next();
      }),
    dispose: () => {
      isDisposed = true;
      end();
      settle();
    },
  };
}
