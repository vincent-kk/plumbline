import { GIT_OPTION } from './options';

/**
 * The options of the `status` this layer runs. Each states what a setting of the user could
 * change, and none lets git write. A repository's own `clean` filter still runs for a file whose
 * time changed, so this is for trusted workspaces only.
 */
export const GIT_STATUS = [
  '--porcelain=v2',
  GIT_OPTION.nulTerminated,
  // Tells the branch also when it has no commit yet, which only writing commands tell else.
  '--branch',
  '--no-ahead-behind',
  GIT_OPTION.noRenames,
  // Looking for edits inside a submodule would start git there, with the settings kept there.
  '--ignore-submodules=dirty',
  '--untracked-files=all',
] as const;
