import type {
  CompilerAnswer,
  CompilerQuestion,
} from '#core/features/pull-request/diff/types/compilerThread';
import { judgeChanges } from './judgeChanges';
import { stripComments } from './stripComments';

/** Answers one question to the compiler. */
export function answerQuestion(question: CompilerQuestion): CompilerAnswer {
  if (question.kind === 'judge') {
    return judgeChanges(question.comparison);
  }
  const base = stripComments(question.base);
  const head = stripComments(question.head);
  return base === undefined || head === undefined
    ? { kind: 'not-judged', why: 'syntax' }
    : {
        ...{ kind: 'stripped', base: base.text, head: head.text },
        ...{ baseLines: base.lines, headLines: head.lines },
        isWhole:
          base.text === question.base.text && head.text === question.head.text,
      };
}
