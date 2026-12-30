import type { PullTrace } from '@plumbline/tools/pr-trace';
import type { PullAnswer, Reason, ToldPull } from '../../types/answers';

/** Gives the reason of a trace. The tracer names the server of an unsupported remote, and none when there is no such remote. */
function reasonOf({
  circumstance,
  grade,
  host,
}: Partial<PullTrace>): Reason | undefined {
  if (circumstance === 'unsupported-host' && host === undefined) {
    return 'no-github-remote';
  }
  return circumstance ?? (grade === undefined ? 'git-failed' : undefined);
}

/** Gives what the program tells of a trace. One that has neither an answer nor a reason was left by a git that failed. */
export function pullAnswer(trace: PullTrace | undefined): PullAnswer {
  const { grade, number, pulls = [], url } = trace ?? {};
  const why = reasonOf(trace ?? {});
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
