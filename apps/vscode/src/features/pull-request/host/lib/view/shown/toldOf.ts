import { circumstanceRow } from '#vscode/tools/pull-words';
import { REVIEW_TEXT } from '#vscode/features/pull-request/host/constants/presentation';
import type { Problem } from '#vscode/features/pull-request/host/types/review';
import type { Told } from '#vscode/features/pull-request/host/types/toPage';

const joined = (...parts: readonly (string | undefined)[]) =>
  parts.filter((part) => part !== undefined).join(REVIEW_TEXT.separator);

/**
 * Says what a problem is and what the user can do about it.
 * @param timeZone - The zone of the time a limit ends; local when omitted.
 */
export function toldOf(problem: Problem, timeZone?: string): Told {
  const { problems } = REVIEW_TEXT;
  if (problem.kind === 'github' || problem.kind === 'remote') {
    const { circumstance } = problem;
    const row = circumstanceRow(problem, circumstance, timeZone);
    const text = joined(row.text, row.detail);
    if (problem.kind === 'github') {
      const act = circumstance === 'auth-required' ? 'signIn' : 'retry';
      return { kind: 'problem', text, act };
    }
    const act = circumstance === 'remote-undecided' ? 'repository' : 'retry';
    return { kind: 'note', text, act };
  }
  if (problem.kind === 'git-sign-in' || problem.kind === 'git-host-key') {
    const { kind, text, rest } = problems[problem.kind];
    return { kind, text: `${text} ${problem.host}. ${rest}`, act: 'retry' };
  }
  if (problem.kind === 'no-such-pull') {
    return problems[problem.kind];
  }
  const isCut = problem.kind === 'base-not-found' && problem.isShallow;
  const reason =
    problem.kind === 'git'
      ? problem.reason
      : isCut
        ? REVIEW_TEXT.cloneEnd
        : undefined;
  const { kind, text } = problems[problem.kind];
  return { kind, text: joined(text, reason), act: 'retry' };
}
