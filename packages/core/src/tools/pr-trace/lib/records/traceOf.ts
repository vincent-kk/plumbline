import { pullUrl, repositoryUrl } from '#core/tools/github';
import { PULL_GRADE } from '#core/tools/pr-trace/constants/traces';
import type { PullTrace } from '#core/tools/pr-trace/types/pullTrace';
import type { TraceRecord } from '#core/tools/pr-trace/types/traceRecord';
import { circumstanceOf } from './circumstanceOf';
import { pullDetails } from './pullDetails';

/**
 * Gives the trace to show for what is remembered about a commit (cards `prt-4`, `len-24`).
 * @param now - The time in Unix seconds.
 */
export function traceOf(record: TraceRecord, now: number): PullTrace {
  const { github, local } = record;
  const asked =
    record.choice?.kind === 'chosen' ? record.choice.repository : undefined;
  const rest = {
    ...pullDetails(record, asked),
    ...(asked === undefined
      ? {}
      : { host: asked.host, repositoryUrl: repositoryUrl(asked) }),
    ...circumstanceOf(record, now),
  };
  const answer = local?.answer;
  const said = github?.choice;
  if (
    said?.kind === 'merged' ||
    said?.kind === 'open' ||
    said?.kind === 'none'
  ) {
    const number = said.kind === 'none' ? undefined : said.number;
    const fromTitle = said.kind === 'merged' ? said.fromTitle : undefined;
    const isSure =
      said.kind === 'merged' && said.certain && fromTitle !== 'other-time';
    // A number GitHub says is no pull request is not worth telling.
    const refuted = said.kind === 'none' ? said.refuted : undefined;
    const merged = isSure ? PULL_GRADE.confirmed : PULL_GRADE.unconfirmed;
    return {
      grade: said.kind === 'merged' ? merged : PULL_GRADE[said.kind],
      ...(said.kind === 'none' ? {} : { number: said.number }),
      ...(said.kind === 'none' || asked === undefined
        ? {}
        : { url: pullUrl({ ...asked, ...said.repository }, said.number) }),
      ...(fromTitle === 'same-time' && { isRewritten: true }),
      ...(answer === undefined ||
      answer.number === number ||
      answer.number === refuted
        ? {}
        : { localNumber: answer.number }),
      isStored: github?.isStored === true,
      ...rest,
    };
  }
  if (answer === undefined) {
    return { isStored: false, ...rest };
  }
  return {
    grade: PULL_GRADE.unconfirmed,
    ...answer,
    ...(asked === undefined ? {} : { url: pullUrl(asked, answer.number) }),
    isStored: local?.isStored === true,
    ...rest,
  };
}
