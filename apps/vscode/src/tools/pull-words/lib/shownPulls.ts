import type { PullTrace } from '@plumbline/core/tools/pr-trace';

/** A pull request to tell of; the repository of its number may not be known yet. */
export type ShownPull = Omit<NonNullable<PullTrace['pulls']>[number], 'url'> & {
  readonly url?: string;
};

/** Gives the pull requests of a commit, the one that brought it first. */
export function shownPulls(trace: PullTrace | undefined): readonly ShownPull[] {
  const { pulls, number, url } = trace ?? {};
  return (
    pulls ??
    (number === undefined
      ? []
      : [{ number, ...(url !== undefined && { url }) }])
  );
}
