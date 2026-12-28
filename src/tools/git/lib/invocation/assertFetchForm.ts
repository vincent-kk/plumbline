import { GIT_FETCH } from '../../constants/fetchForms';
import { OBJECT_ID } from '../../constants/objectId';
import { isFetchRemote } from './isFetchRemote';

/** The head GitHub keeps for a pull request, also one from a fork. */
const PULL_HEAD = /^refs\/pull\/[1-9]\d*\/head$/;

const isSame = (args: readonly string[], form: readonly string[]) =>
  args.length === form.length && form.every((word, at) => args[at] === word);

/**
 * Checks the arguments of `fetch` against the forms of `GIT_FETCH`.
 * @throws TypeError for any other option, for a reference other than the head of one pull
 *   request, and for a remote written as an address.
 */
export function assertFetchForm(args: readonly string[]): void {
  const { pull, objects } = GIT_FETCH;
  const [first = '-', ...options] = args;
  const isObjects = !first.startsWith('-') && isSame(options, objects);
  const [remote = ':', ...wants] = args.slice(pull.length);
  const isPull =
    isSame(args.slice(0, pull.length), pull) &&
    isFetchRemote(remote) &&
    wants.length > 0 &&
    (wants.every((want) => OBJECT_ID.test(want)) ||
      (wants.length === 1 && PULL_HEAD.test(wants[0] ?? '')));
  if (!isObjects && !isPull) {
    throw new TypeError('git fetch runs only in the forms of GIT_FETCH');
  }
}
