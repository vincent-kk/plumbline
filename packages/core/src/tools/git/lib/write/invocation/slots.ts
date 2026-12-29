import { OBJECT_ID } from '#core/tools/git/constants/objectId';
import { isNewRefName } from './isNewRefName';
import { isRefName } from './isRefName';

/** What git writes where there is no object. */
const NOTHING = /^0+$/;

/** A name of a branch, a tag or a remote-tracking branch from its beginning. */
const WHOLE_NAME = /^refs\/(?:heads|tags|remotes)\/(.+)$/s;

const isWhole = (ref: string) => isRefName(WHOLE_NAME.exec(ref)?.[1] ?? '');
/** A remote also has names that nobody makes with git, such as `refs/pull/5/head`. */
const isThere = (ref: string) => ref.startsWith('refs/') && isRefName(ref);

/** Gives a word back when it is one, so that nothing else reaches git. */
const checked =
  (what: string, isValid: (word: string) => boolean) =>
  (word: string): string => {
    if (typeof word !== 'string' || !isValid(word)) {
      throw new TypeError(`not ${what}`);
    }
    return word;
  };

/**
 * A word with a text that the user wrote. It must not get into a log, which users attach to their reports: a message can
 * hold a password that looks like no known one.
 */
export interface PrivateWord {
  /** What git gets. */
  readonly given: string;
  /** What a log is told instead. */
  readonly told: string;
}

/** The words of a write that come from outside; each function throws a TypeError for another. */
export const SLOT = {
  /** An existing name, which goes behind the end of the options. */
  name: checked('a name', isRefName),
  /** Also behind the end of the options, `switch` takes `-` for the branch before. */
  nameToSwitch: checked(
    'a name to switch to',
    (name) => isRefName(name) && name !== '-',
  ),
  newName: checked('a new name', isNewRefName),
  ref: checked('a whole reference name', isWhole),
  /** What a remote is asked for; nothing is written by it. */
  askedRef: checked('a whole name on a remote', isThere),
  id: checked(
    'a whole object id',
    // Moving a branch to the id of nothing would delete it.
    (id) => OBJECT_ID.test(id) && !NOTHING.test(id),
  ),
  remote: checked('the name of a remote', isNewRefName),
  /** A text that the user wrote, behind an option. */
  text: (option: string, text: string): PrivateWord => ({
    given: option + checked('a text', (one) => !one.includes('\0'))(text),
    told: `${option}<${text.length} characters>`,
  }),
  line: checked('a line', (text) => !/[\0\n]/.test(text)),
} as const;
