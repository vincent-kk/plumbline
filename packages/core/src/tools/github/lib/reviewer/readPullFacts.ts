import { OBJECT_ID } from '#core/tools/git';
import { PULL_STATES } from '../../constants/pullStates';
import type { PullFacts } from '../../types/pullRequests';
import { cutTitle } from '../pulls/cutTitle';

const isId = (value: unknown): value is string =>
  typeof value === 'string' && OBJECT_ID.test(value);

const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;

/**
 * Reads the facts of a pull request. The ids become arguments of git and the counts are
 * compared with git's, so each must be what it claims to be.
 * @param pull - The field of the answer.
 * @param number - The number that was asked for.
 * @returns The facts, or `undefined` when a field is missing or of another form.
 */
export function readPullFacts(
  pull: unknown,
  number: number,
): PullFacts | undefined {
  const fields = (pull ?? {}) as Partial<Record<string, unknown>>;
  const { title, baseRefName: name, baseRefOid, headRefOid: head } = fields;
  const { changedFiles: files, additions, deletions } = fields;
  const { oid: merge } = (fields.mergeCommit ?? {}) as { oid?: unknown };
  const state = PULL_STATES.get(fields.state);
  if (
    fields.number !== number ||
    typeof title !== 'string' ||
    typeof name !== 'string' ||
    state === undefined ||
    !isId(baseRefOid) ||
    !isId(head) ||
    !(merge === undefined || isId(merge)) ||
    !isCount(files) ||
    !isCount(additions) ||
    !isCount(deletions)
  ) {
    return undefined;
  }
  return {
    number,
    title: cutTitle(title),
    state,
    base: { name, commit: baseRefOid },
    head,
    ...(merge === undefined ? {} : { merge }),
    files,
    additions,
    deletions,
  };
}
