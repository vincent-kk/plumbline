import type { Feature } from '../feature';
import { pause } from '#vscode/__tests__/extension/windowHelpers';
import { changeRepository } from './changeRepository';
import { compare } from './compare';
import { editFile } from './editFile';
import { readFiles } from './readFiles';
import { readGraph } from './readGraph';
import { readHistories } from './readHistories';
import { reviewPulls } from './reviewPulls';

/** The parts of a round by the names that `--only` takes, in their order. */
export const FEATURES: Readonly<Record<string, Feature>> = {
  files: readFiles,
  edits: editFile,
  histories: readHistories,
  comparisons: compare,
  repository: changeRepository,
  graph: readGraph,
  pulls: reviewPulls,
};

/** Does nothing, to see how much the memory of VS Code goes up and down by itself. */
export const IDLE = 'idle';
export const idle: Feature = () => pause(1_500).then(() => undefined);
