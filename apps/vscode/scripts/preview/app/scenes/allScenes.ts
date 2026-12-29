import { COMPARISON_SCENES } from './comparisonScenes';
import { FILE_BLAME_SCENES } from './fileBlameScenes';
import { FILE_SCENES } from './fileScenes';
import { GRAPH_SCENES } from './graphScenes';
import { HOVER_SCENES } from './hoverScenes';
import { CHANGED_FILES_SCENES } from './changedFilesScenes';
import { FUNCTION_SCENES, HISTORY_SCENES } from './historyScenes';
import { COMMIT_DETAILS_SCENES } from './commitDetailsScenes';
import { LINE_SCENES } from './lineScenes';
import { PICTURE_SCENES } from './pictureScenes';
import { PULL_SCENES } from './pullScenes';
import { REVIEW_SCENES } from './reviewScenes';
import type { Scene } from './scene';
import { STATUS_SCENES } from './statusScenes';

/** Every scene, in the order `Next Scene` walks. */
export const SCENES: readonly Scene[] = [
  ...LINE_SCENES,
  ...HOVER_SCENES,
  ...PULL_SCENES,
  ...FILE_BLAME_SCENES,
  ...FILE_SCENES,
  ...STATUS_SCENES,
  ...COMMIT_DETAILS_SCENES,
  ...CHANGED_FILES_SCENES,
  ...HISTORY_SCENES,
  ...FUNCTION_SCENES,
  ...GRAPH_SCENES,
  ...REVIEW_SCENES,
  ...COMPARISON_SCENES,
  ...PICTURE_SCENES,
];
