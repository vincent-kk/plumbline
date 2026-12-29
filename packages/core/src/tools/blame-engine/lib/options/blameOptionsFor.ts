import { GIT_OPTION } from '#core/tools/git';
import { IGNORE_REVS_FILE } from '../../constants/blameFormat';
import { IGNORE_FILE_USE } from '../../constants/ignoreFileUses';
import type { BlameOptions, BlameSettings } from '../../types/blameSettings';

/** Makes `blame` compare lines with whitespace ignored. */
const IGNORE_WHITESPACE = '-w';

/** Names a file of revisions whose changes `blame` passes over. */
const IGNORE_REVS_OPTION = '--ignore-revs-file';

/**
 * Chooses the blame options of a request (cards `bl-8`, `bl-9`).
 * @param ignoreHash - The SHA-256 of the worktree's ignore file, or `undefined` when
 *   it cannot be read; the file is passed only when the setting is on and it exists.
 * @param refused - Ignore file hashes git refused before; such a file is not passed
 *   again, and the options say `invalid`.
 * @returns The arguments and key text; with the ignore file, also the options to fall
 *   back to without it.
 */
export function blameOptionsFor(
  settings: BlameSettings,
  ignoreHash: string | undefined,
  refused: ReadonlySet<string>,
): BlameOptions {
  const args = settings.detectMovedLines
    ? [IGNORE_WHITESPACE, GIT_OPTION.detectMoves]
    : [IGNORE_WHITESPACE];
  const plain = { args, keyText: args.join(' ') };
  if (!settings.useIgnoreRevsFile || ignoreHash === undefined) {
    return plain;
  }
  const invalid: BlameOptions = {
    ...plain,
    ignoreFile: IGNORE_FILE_USE.invalid,
    ignoreHash,
  };
  return refused.has(ignoreHash)
    ? invalid
    : {
        args: [...args, IGNORE_REVS_OPTION, IGNORE_REVS_FILE],
        keyText: `${plain.keyText} ${IGNORE_REVS_OPTION}=sha256:${ignoreHash}`,
        ignoreFile: IGNORE_FILE_USE.applied,
        ignoreHash,
        fallback: invalid,
      };
}
