import { COMMIT_LIMIT_MIB } from './commitLimit';

/** The texts of a read-only document. */
export const REVISION_TEXT = {
  noQuery: 'This address names no version of a file.',
  unknownRepository:
    'Open a file of the repository, then open this version again.',
  gone: 'This version is not in the repository any more. Open it again from where it was listed.',
  notFetched:
    'This version has not been fetched yet. Open it again from where it was listed to fetch it.',
  notReached:
    'This version could not be fetched. Open it again from where it was listed to try once more.',
  notUtf8:
    'The name of this file is not UTF-8, so git cannot be asked for this version.',
  /** Before the kind of the failure. */
  unreadable: 'git could not read this version',
  /** In the title of a tab that lacks files: around the places of the first and the last one, and before the number of all. */
  page: { separator: ' · ', to: '–', of: 'of' },
  /** Before and after the size of a file. */
  binary: ['This is a binary file of', 'bytes'],
  /** The last line of a commit document cut at its limit. */
  commitCut: `… The rest of this commit is not shown: it is larger than ${COMMIT_LIMIT_MIB} MiB.`,
} as const;
