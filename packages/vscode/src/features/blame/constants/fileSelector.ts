import { FILE_SCHEME } from '@plumbline/core/tools/repo';
import { REVISION_SCHEME } from '#vscode/tools/revisions';

/** The scheme by which VS Code's own git extension shows a file of a commit or of the index. */
export const GIT_SCHEME = 'git';

/** The selector of what is shown over whole files: files on disk only, never output, untitled documents or versions of a file. */
export const FILE_SELECTOR = { scheme: FILE_SCHEME } as const;

/** The selector of the hover: files, and both sides of a comparison, each scheme by its name. */
export const HOVER_SELECTOR = [
  FILE_SELECTOR,
  { scheme: GIT_SCHEME },
  { scheme: REVISION_SCHEME },
] as const;
