import type { HoverFrame } from '#vscode/features/blame/types/hoverCard';
import type { LineLink } from '#vscode/features/blame/types/lineLink';
import type { Markup } from '#vscode/features/blame/types/markup';
import { commandLink } from '../markup/commandLink';
import { icon } from '../markup/icon';

/** Pixels between two tools of a group. */
export const TOOL_GAP = 7;

/** A tool of the hover: an icon with its name as the tooltip, which runs a command on the line. */
export const toolLink = (
  { icon: id, text }: { readonly icon: string; readonly text: string },
  command: string,
  target: LineLink,
  { letters }: Pick<HoverFrame, 'letters'>,
): Markup => commandLink(icon(id, letters, text), command, target, text);
