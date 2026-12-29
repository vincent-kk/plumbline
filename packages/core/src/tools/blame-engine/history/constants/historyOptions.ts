import { GIT_DIFF_FORM, GIT_OPTION } from '#core/tools/git';

/** Shows a merge as what it changed on the branch it was made on. */
export const FIRST_PARENT_DIFF = '--diff-merges=first-parent';

/**
 * The fixed diff options of a commit patch (this module's `DETAIL.md`): they override
 * every setting that would start a configured command or change the patch's form.
 */
export const PATCH_OPTIONS: readonly string[] = [
  GIT_OPTION.useMailmap,
  GIT_OPTION.encodingUtf8,
  ...GIT_DIFF_FORM,
  '--default-prefix',
  '-U3',
  FIRST_PARENT_DIFF,
  '--stat',
  '--patch',
  '--date=iso-strict',
  '--format=commit %H%nAuthor: %aN <%aE>%nDate:   %ad%n%n%w(0,4,4)%B',
];

/** Takes only a file with the same content for a renamed one. Its id tells that, so git reads no content for it. */
export const SAME_CONTENT_MOVES = '-M100%';
