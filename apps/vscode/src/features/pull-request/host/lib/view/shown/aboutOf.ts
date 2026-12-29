import { cleanText } from '@plumbline/core/tools/safe-text';
import type { OpenedPull } from '@plumbline/core/tools/github';
import type { PullAbout } from '#vscode/features/pull-request/host/types/toPage';
import { accountText } from '../../accounts/accountText';

/** Every character that is no part of a text but a space, a tab and the end of a line. */
const CONTROLS = /[^\P{Cc}\t\n\r]|\p{Bidi_Control}/gu;

/**
 * Makes what is told of a pull request above its files.
 * @param unsent - How much waits to be sent, by `countUnsent`.
 */
export function aboutOf(opened: OpenedPull, unsent: number): PullAbout {
  const { author, branch, checks, decision, facts } = opened;
  const { additions, base, deletions, files, number, state, title } = facts;
  const { commits, id, isMine, missing, updatedAt, viewer } = opened;
  return {
    ...{ id, number, state, updatedAt, isMine, missing, unsent },
    ...{ files, additions, deletions, commits },
    ...{ title: cleanText(title), branch: cleanText(branch) },
    base: cleanText(base.name),
    bodyHtml: opened.bodyHtml.replace(CONTROLS, ''),
    ...(author !== undefined && { author: accountText(author, viewer) }),
    ...(decision && { decision }),
    ...(checks && { checks }),
  };
}
