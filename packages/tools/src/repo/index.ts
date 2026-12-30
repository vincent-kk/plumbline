export { FILE_SCHEME } from './constants/fileScheme';
export { GIT_BOUNDARY_FILE } from './constants/gitFileNames';
export { PROMISOR_CONFIG_PATTERN } from './constants/promisorConfig';
export {
  createCommitMemory,
  type CommitMemory,
  type CommitsInUse,
} from './lib/commitMemory/createCommitMemory';
export { listCommits, type ListedCommit } from './lib/commit/listCommits';
export { readFirstParentChain } from './lib/commit/readFirstParentChain';
export { resolveCommit } from './lib/commit/resolveCommit';
export { readFileMark } from './lib/fileMark/readFileMark';
export { followsOtherRemote } from './lib/head/followsOtherRemote';
export { readCheckedOut } from './lib/head/readCheckedOut';
export { readHead } from './lib/head/readHead';
export { remoteBranch } from './lib/head/remoteBranch';
export { createRepoLocator } from './lib/locate/createRepoLocator';
export { hasCommitGraph } from './lib/commitGraph/hasCommitGraph';
export { optimizeRepository } from './lib/optimize/optimizeRepository';
export { isRangeInDoubt } from './lib/shallow/isRangeInDoubt';
export { listBehindEnd } from './lib/shallow/listBehindEnd';
export { readBoundaries } from './lib/shallow/readBoundaries';
export { readCutCommits } from './lib/shallow/readCutCommits';
export { readUser } from './lib/user/readUser';
export {
  createChangeGate,
  type ChangeGate,
  type WorktreeWatch,
} from './lib/watch/createChangeGate';
export type { CheckedOut } from './types/checkedOut';
export type { GitUser } from './types/gitUser';
export type {
  LocatedFile,
  RepoChange,
  RepoLocator,
  RepoWorktree,
} from './types/repoWorktree';
