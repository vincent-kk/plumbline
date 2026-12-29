import type {
  HoverCommit,
  HoverFrame,
} from '#vscode/features/blame/types/hoverCard';
import type { Markup } from '#vscode/features/blame/types/markup';
import { COMMIT_ACTS, COMMIT_TEXT, shortId } from '#vscode/tools/commit-facts';
import { commandLink } from '../markup/commandLink';
import { escapeText } from '../markup/gates/escapeText';
import { markup } from '../markup/gates/markup';
import { icon } from '../markup/icon';
import { inColor } from '../markup/inColor';
import { joinMarkup } from '../markup/joinMarkup';
import { space } from '../markup/space';
import { fileTools } from './fileTools';
import { TOOL_GAP, toolLink } from './toolLink';

/** What decides which tools a line has. */
export interface ToolChoice extends Pick<
  HoverCommit,
  'hasPrevious' | 'isIgnored'
> {
  /** Whether the page of the commit on GitHub is known. */
  readonly isOnGithub: boolean;
}

/**
 * The row of tools of a committed line in groups: the commit, the file, and GitHub. A tool that could do nothing is
 * left out.
 */
export function toolRow(
  target: HoverCommit['target'],
  frame: HoverFrame,
  { hasPrevious, isIgnored, isOnGithub }: ToolChoice,
): Markup {
  const { actions } = COMMIT_ACTS;
  const { commands, letters } = frame;
  const chip = () => {
    const { icon: id, text } = actions.openCommit;
    const short = escapeText(shortId(target.commit));
    const face = markup`${icon(id, letters)}${space(4)}${short}`;
    const tip = isIgnored ? `${text}. ${COMMIT_TEXT.ignoredTip}` : text;
    const link = commandLink(face, commands.openCommit, target, tip);
    return markup`<span style="background-color:var(--vscode-textCodeBlock-background);border-radius:4px;">${space(4)}${link}${space(4)}</span>`;
  };
  const gap = space(TOOL_GAP);
  const groups = [
    joinMarkup(
      [
        chip(),
        toolLink(actions.copyCommitId, commands.copyCommitId, target, frame),
        toolLink(actions.showInGraph, commands.showInGraph, target, frame),
      ],
      gap,
    ),
    fileTools(target, frame, { hasPrevious, hasHistory: true }),
    ...(isOnGithub
      ? [
          toolLink(
            actions.commitOnGithub,
            commands.openCommitOnGithub,
            target,
            frame,
          ),
        ]
      : []),
  ];
  const bar = inColor('disabledForeground', escapeText('|'));
  return joinMarkup(groups, markup`${gap}${bar}${gap}`);
}
