import type { StepRunner } from '#core/features/graph/actions/types/operationSpec';
import type {
  RawCommit,
  ReplayedCommit,
  WantedCommit,
} from '#core/features/graph/actions/types/rawCommit';
import type { CommitGroup } from '#core/features/graph/actions/types/rewritePlan';
import type { Sha } from '#core/tools/git';
import { refuse } from '../engine/refuse';
import { authorOf } from './authorOf';
import { joinedMessage } from './joinedMessage';
import { replay } from './replay';

/** The new history, which nothing leads to yet. */
export interface MadeCommits {
  readonly made: readonly WantedCommit[];
  readonly tip: Sha;
  readonly tree: Sha;
  readonly dropped: readonly Sha[];
}

/** A name of which git leaves nothing. It writes no such author, signed or not. */
const NO_NAME = /^[\s,:;<>"'\\]*$/;
/** Seconds before 1970, or more than a clock of 64 bits has. */
const NO_DATE = /^(?:-|\d{19})/;

/** Gives a commit that stays alone as it is, and joined ones in UTF-8 under the first author. */
function contentsOf(
  commits: readonly RawCommit[],
  message: string | undefined,
): Pick<RawCommit, 'author' | 'encoding' | 'message'> {
  const [first] = commits;
  if (first === undefined) {
    throw new TypeError('a group without a commit');
  }
  if (commits.length === 1) {
    const { author, encoding, message: own } = first;
    return { author, message: own, ...(encoding && { encoding }) };
  }
  const { name, email, date } = authorOf(first);
  return {
    author: Buffer.from(`${name} <${email}> ${date}`),
    message: Buffer.from(joinedMessage(commits, message)),
  };
}

/**
 * Makes the commits of a plan as objects, one after the other.
 * @param base - The commit they begin on, with its files; none when the first of all is among them.
 */
export async function makeCommits(
  steps: StepRunner,
  groups: readonly CommitGroup[],
  commits: ReadonlyMap<Sha, ReplayedCommit>,
  base: { readonly commit?: Sha; readonly tree: Sha },
  isSigned: boolean,
): Promise<MadeCommits> {
  const made: WantedCommit[] = [];
  const dropped: Sha[] = [];
  let { commit: tip, tree } = base;
  for (const { commits: ids, message } of groups) {
    const members = ids.flatMap((id) => commits.get(id) ?? []);
    const before = tree;
    for (const member of members) {
      tree = await replay(steps, tree, member);
    }
    const [only] = members;
    const wasEmpty = only?.tree === only?.parentTree;
    if (members.length === 1 && tree === before && !wasEmpty) {
      dropped.push(...ids);
      continue;
    }
    const contents = contentsOf(members, message);
    const parents = tip === undefined ? [] : [tip];
    const author = authorOf(only ?? refuse('changed'));
    const { exitCode, giveUp, stdout } = await steps.compute({
      ...{ form: 'make-commit', tree, parents, isSigned },
      ...{ message: contents.message, author },
      ...(contents.encoding && { encoding: contents.encoding }),
    });
    if (exitCode !== 0) {
      const isWritable =
        !NO_NAME.test(author.name) && !NO_DATE.test(author.date);
      if (isWritable && !isSigned) {
        giveUp();
      }
      refuse(isWritable ? 'cannot-sign' : 'author-not-kept', {
        commit: ids[0],
      });
    }
    tip = Buffer.from(stdout).toString().trim();
    made.push({ commit: tip, tree, parents, ...contents });
  }
  return { made, tip: tip ?? refuse('nothing-to-do'), tree, dropped };
}
