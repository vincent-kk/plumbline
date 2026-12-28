import { TEXTS } from '../../constants/texts';
import type { Draft } from '../../types/told';
import type { PageModel } from '../model/createPageModel';
import { counted } from './counted';

/**
 * Names everything that goes to GitHub with the review: what the user did, the message, and a verdict that says something
 * by itself.
 */
export const whatWaits = (
  { message, verdict }: Omit<Draft, 'turn'>,
  { comments, files }: PageModel['unsent'],
): readonly string[] => [
  ...(files > 0 ? [`${TEXTS.viewed} ${files}`] : []),
  ...(comments > 0 ? [counted(comments, TEXTS.counted.comment)] : []),
  ...(message.trim() === '' ? [] : [TEXTS.waitingMessage]),
  ...(verdict === 'comment' ? [] : [TEXTS.waitingVerdict[verdict]]),
];
