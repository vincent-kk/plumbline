import type { createLenses } from '../lenses/createLenses';
import {
  CODE_LENS_COMMANDS,
  COMMANDS,
  FILE_COMMANDS,
  HOVER_COMMANDS,
  MENU_COMMANDS,
} from '../../constants/commands';

/** Gives what each command of the lenses does, by its id. Those that take no argument drop what VS Code gives. */
export const lensCommands = (
  lens: ReturnType<typeof createLenses>,
): Readonly<Record<string, (argument?: unknown) => unknown>> => ({
  [COMMANDS.fetchMissingObjects]: () => lens.fetchActive(),
  [COMMANDS.openCommit]: lens.openCommit,
  [COMMANDS.openCommitPatch]: lens.openCommitPatch,
  [COMMANDS.copyCommitId]: lens.copyCommitId,
  [COMMANDS.openCommitOnGithub]: lens.openCommitOnGithub,
  [COMMANDS.showCommitInGraph]: lens.showCommitInGraph,
  [COMMANDS.openFileAtCommit]: lens.openFileAtCommit,
  [COMMANDS.openPreviousChange]: lens.openPreviousChange,
  [COMMANDS.showFileHistory]: lens.showFileHistory,
  [COMMANDS.toggleFileBlame]: lens.toggleFileBlame,
  [COMMANDS.toggleCommits]: lens.toggleCommits,
  [COMMANDS.hideCommits]: (args) => lens.showCommits(false, args),
  [COMMANDS.showCommits]: (args) => lens.showCommits(true, args),
  [COMMANDS.lookUpPullRequest]: lens.lookUpPullRequest,
  [COMMANDS.openPullRequest]: lens.openPullRequest,
  [COMMANDS.copyPullRequestLink]: lens.copyPullRequestLink,
  [COMMANDS.pinCommitDetails]: () => lens.pinCommitDetails(true),
  [COMMANDS.unpinCommitDetails]: () => lens.pinCommitDetails(false),
  [COMMANDS.openHistoryPull]: lens.history.openPull,
  [COMMANDS.openHistoryCommit]: lens.history.openCommit,
  [COMMANDS.copyHistoryCommitId]: lens.history.copyCommitId,
  [COMMANDS.showHistoryInGraph]: lens.history.showInGraph,
  [FILE_COMMANDS.openChangedFile]: lens.openChangedFile,
  [FILE_COMMANDS.openHistoryChange]: lens.history.openChange,
  [FILE_COMMANDS.fetchHistory]: lens.history.fetchRest,
  [HOVER_COMMANDS.showView]: lens.showHoverView,
  [CODE_LENS_COMMANDS.showFunctionHistory]: lens.showFunctionHistory,
  [MENU_COMMANDS.show]: () => lens.showMenu(),
});
