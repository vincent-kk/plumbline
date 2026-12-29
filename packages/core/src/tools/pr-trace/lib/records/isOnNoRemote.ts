import { NOT_ASKED } from '#core/tools/pr-trace/constants/remotes';
import type { Placement } from '#core/tools/pr-trace/types/placement';

/** Whether nobody is asked because no remote-tracking reference contains the commit. */
export function isOnNoRemote(choice: Placement): boolean {
  return choice.kind === 'none' && choice.reason === NOT_ASKED.notOnRemote;
}
