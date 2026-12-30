import type { Sha } from '#tools/git';
import {
  type GithubFailure,
  type PullsAnswer,
  repositoryName,
} from '#tools/github';
import {
  LOOKUP_STATE,
  RETRY_AFTER_SECONDS,
} from '#tools/pr-trace/constants/traces';
import type { Placement } from '#tools/pr-trace/types/placement';
import { choosePull } from '../../lookup/choosePull';
import { orderPulls } from '../../lookup/orderPulls';
import { checkTitles } from '../../titles/checkTitles';
import type { SaidOfCommit } from '../../titles/judgeTitle';
import { takeAnswer } from './takeAnswer';
import type { TraceContext, TraceJob } from '../../context/traceContext';

/**
 * Asks GitHub about commits, unless a pause holds; the user's request ends most of them. A
 * commit another job is asking about is left to that one, and the user's request waits for it.
 */
export async function remotePhase(
  context: TraceContext,
  job: TraceJob,
  {
    byAddressOnly,
    isUnsure,
    repository,
  }: Extract<Placement, { kind: 'chosen' }>,
  commits: readonly Sha[],
): Promise<void> {
  const { lookup, pauses, pictures } = context;
  const { defaultBranches, asking, nowSeconds } = context;
  const { wt, isForced, isRepeat, signal, stop, update } = job;
  const name = repositoryName(repository);
  const keyOf = (commit: Sha) => JSON.stringify([wt.gitDir, name, commit]);
  // The way of asking depends on whose picture is missing.
  await pictures.prepare(wt, commits);
  if (isForced) {
    const running = await Promise.all(
      commits.map((commit) => asking.get(keyOf(commit)) ?? false),
    );
    if (running.every(Boolean)) {
      return;
    }
  }
  if (signal.aborted) {
    return;
  }
  if (isForced) {
    pauses.end(repository);
  }
  const open = commits.filter((commit) => !asking.has(keyOf(commit)));
  const paused = pauses.find(repository);
  if (paused !== undefined) {
    open.forEach((commit) => update(commit, paused));
    return;
  }
  const askedAt = nowSeconds();
  const left = new Set(open);
  const pictured = pictures.wanted(wt, repository, open);
  const isContained = byAddressOnly !== true && isUnsure !== true;
  const settle = (commit: Sha, said: SaidOfCommit) => {
    left.delete(commit);
    takeAnswer(context, job, repository, commit, said);
  };
  /** The commits whose titles are looked at, and the lookups of the numbers in them. */
  const unnamed = new Set<Sha>();
  const checks: Promise<GithubFailure | undefined>[] = [];
  const take = ({ commits: answers, defaultBranch }: PullsAnswer) => {
    if (defaultBranch !== undefined) {
      defaultBranches.set(name, defaultBranch);
    }
    const bare = new Map<Sha, SaidOfCommit>();
    for (const answer of answers) {
      const choice = choosePull(answer, isContained);
      const pulls = orderPulls(answer.pulls);
      const { commit, authorPicture: picture, isPictureRefused } = answer;
      if (answer.known && picture === undefined && pictured.has(commit)) {
        pictures.giveUp(wt, commit, isPictureRefused !== true);
      }
      const said = { choice, pulls, askedAt, picture };
      if (choice.kind === 'none') {
        bare.set(commit, said);
        unnamed.add(commit);
      } else {
        settle(commit, said);
      }
    }
    if (bare.size > 0) {
      checks.push(
        checkTitles(context, job, repository, bare, isContained, settle),
      );
    }
  };
  const lookUp = async () => {
    const failure = await lookup(repository, open, take, stop, {
      ...{ commits: pictured, onRefused: () => pictures.refuse(repository) },
    });
    const failures = await Promise.all(checks);
    return failure ?? failures.find((one) => one !== undefined);
  };
  job.onAsk();
  const lookingUp = lookUp();
  const isDone = lookingUp.then((failure) => failure?.kind !== 'cancelled');
  open.forEach((commit) => asking.set(keyOf(commit), isDone));
  const release = () =>
    open
      .filter((commit) => asking.get(keyOf(commit)) === isDone)
      .forEach((commit) => asking.delete(keyOf(commit)));
  // A job that starts in the same moment must not leave its commits to this one.
  signal.addEventListener('abort', release, { once: true });
  const failure = await lookingUp;
  release();
  if (failure?.kind === 'cancelled') {
    return;
  }
  if (failure === undefined || failure.kind === 'failed') {
    // The other way of asking may answer, so a picture must not keep to this one.
    [...left]
      .filter((commit) => !unnamed.has(commit))
      .forEach((commit) => pictures.giveUp(wt, commit, false));
  }
  if (failure === undefined) {
    const retryAt = nowSeconds() + RETRY_AFTER_SECONDS;
    const failed = { state: LOOKUP_STATE.unreachable, retryAt };
    left.forEach((commit) => update(commit, failed));
    return;
  }
  const shown = pauses.start(repository, failure, isRepeat);
  left.forEach((commit) => update(commit, shown));
}
