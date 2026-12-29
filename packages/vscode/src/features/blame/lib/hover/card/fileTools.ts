import type { HoverFrame } from '#vscode/features/blame/types/hoverCard';
import type { LineLink } from '#vscode/features/blame/types/lineLink';
import type { Markup } from '#vscode/features/blame/types/markup';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts';
import { joinMarkup } from '../markup/joinMarkup';
import { space } from '../markup/space';
import { TOOL_GAP, toolLink } from './toolLink';

/** Which tools the file of a line has. */
export interface FileTools {
  /** Whether there is a version before the change of the line. */
  readonly hasPrevious: boolean;
  /** Whether any commit has the file. */
  readonly hasHistory: boolean;
}

/** The tools of a line that are about its file; one that could do nothing is left out. */
export function fileTools(
  target: LineLink,
  frame: HoverFrame,
  { hasHistory, hasPrevious }: FileTools,
): Markup {
  const { fileHistory, previousChange } = COMMIT_ACTS.actions;
  const { commands } = frame;
  const tools = [
    ...(hasPrevious
      ? [toolLink(previousChange, commands.previousChange, target, frame)]
      : []),
    ...(hasHistory
      ? [toolLink(fileHistory, commands.fileHistory, target, frame)]
      : []),
  ];
  return joinMarkup(tools, space(TOOL_GAP));
}
