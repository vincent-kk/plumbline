export { GIT_NOTE, GIT_NOTE_REF } from './constants/gitNotes';
export { ROWS_AROUND_HEAD } from './constants/pieces';
export { REF_FOLDER } from './constants/refFolders';
export { ROW_FLAG } from './constants/rowFlag';
export { readOperation } from './lib/changes/readOperation';
export { readGraphChanges } from './lib/changes/readGraphChanges';
export { createGraphReader } from './lib/reader/createGraphReader';
export {
  COUNT_SIDES,
  readDistance,
  type Distance,
} from './lib/refs/readDistance';
export { readGraphRefs } from './lib/refs/readGraphRefs';
export { whereIsCommit, type CommitPlace } from './lib/refs/whereIsCommit';
export { readGraphTexts } from './lib/texts/readGraphTexts';
export type { CommitText } from './types/commitText';
export type { GraphChanges, GraphOperation } from './types/graphChanges';
export type { GraphRequest } from './types/graphReader';
export type { GraphOrder, GraphPiece } from './types/graphRows';
export type {
  ChosenRefs,
  GraphHead,
  GraphLocalBranch,
  GraphRefs,
} from './types/graphRefs';
