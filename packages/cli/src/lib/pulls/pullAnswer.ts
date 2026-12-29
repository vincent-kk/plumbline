import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import type { PullAnswer, ToldPull } from '../../types/answers';

/** Gives what the program tells of a trace. One that has neither an answer nor a reason was left by a git that failed. */
export function pullAnswer(trace: PullTrace | undefined): PullAnswer {
  const { circumstance, grade, number, pulls = [], url } = trace ?? {};
  const why = circumstance ?? (grade === undefined ? 'git-failed' : undefined);
  const [first, ...rest] = pulls.map(
    ({ number: one, state, title, url: page }): ToldPull => ({
      ...{ number: one, url: page },
      ...(title !== undefined && { title }),
      ...(state !== undefined && { state }),
    }),
  );
  const pull =
    first ??
    (number === undefined
      ? undefined
      : { number, ...(url !== undefined && { url }) });
  return {
    certainty: grade ?? 'unknown',
    ...(pull && { pull }),
    ...(rest.length > 0 && { others: rest }),
    ...(why !== undefined && { why }),
  };
}
