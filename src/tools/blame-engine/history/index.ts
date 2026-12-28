export { lineOrigin } from './lib/lineOrigin';
export { listFileHistory } from './lib/listFileHistory';
export { readCommitBody } from './lib/readCommitBody';
export { readCommitFiles } from './lib/readCommitFiles';
export { readCommitPatch } from './lib/readCommitPatch';
export {
  readCommittedLines,
  type CommittedLines,
  type PresentLines,
} from './lib/readCommittedLines';
export { readLineDiff } from './lib/readLineDiff';
export { readLineHistory } from './lib/readLineHistory';
export { createRevisionFileReader } from './lib/contents/createRevisionFileReader';
export { resolveCommitId } from './lib/resolveCommitId';
export { parseChanges } from './lib/utils/parseChanges';
export type {
  CommitFile,
  CommitFiles,
  CommitFilesOptions,
  FileHistory,
  LineChange,
  LineDiff,
  LineHistory,
  LineHistoryOptions,
  LineOrigin,
  LinePlace,
} from './types/history';
