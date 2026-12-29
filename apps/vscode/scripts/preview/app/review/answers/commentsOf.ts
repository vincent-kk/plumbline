import type {
  ChangedFile,
  CommentJudge,
  CommentVerdict,
} from '@plumbline/core/features/pull-request/diff';
import type { MadeUpFile } from '../madeUpPull';
import { withoutComments } from './withoutComments';

const JUDGED = /\.[cm]?[jt]sx?$/;
const UNJUDGED = { kind: 'not-judged', why: 'language' } as const;
const NO_CHANGE = {
  kind: 'judged',
  isCommentsOnly: false,
  changes: [],
} as const;

/**
 * Judges the comments of made-up files by what is written down for each.
 * @param fileAt - Gives the file that is shown under a path.
 */
export function commentsOf(
  fileAt: (path: string) => MadeUpFile | undefined,
): Pick<CommentJudge, 'judge' | 'judgeAll' | 'withoutComments'> {
  const textsOf = (path: string) => {
    const { after = '', before = '', verdict = NO_CHANGE } = fileAt(path) ?? {};
    return JUDGED.test(path) &&
      typeof before === 'string' &&
      typeof after === 'string'
      ? { after, before, verdict }
      : undefined;
  };
  const verdictOf = ({ path }: Pick<ChangedFile, 'path'>): CommentVerdict => {
    const found = textsOf(path);
    return found === undefined
      ? UNJUDGED
      : { ...found.verdict, isHead: (text) => text === found.after };
  };
  return {
    judge: async (_wt, file) => verdictOf(file),
    judgeAll: async (_wt, _span, files) => files.map(verdictOf),
    withoutComments: async (_wt, { path }) => {
      const found = textsOf(path);
      if (found === undefined) {
        return UNJUDGED;
      }
      const [base, head] = [
        withoutComments(found.before),
        withoutComments(found.after),
      ];
      return {
        ...{ kind: 'stripped', base: base.text, head: head.text },
        ...{ baseLines: base.lines, headLines: head.lines },
        isWhole: base.text === found.before && head.text === found.after,
      };
    },
  };
}
