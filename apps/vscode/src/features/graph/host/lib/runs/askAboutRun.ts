import { HOST_REFUSAL } from '../../constants/refusals';
import type { HostWindow } from '../../types/hostDeps';
import type { HostMessage, HostRefusal } from '../../types/hostMessage';
import type { PageMessage } from '../../types/pageMessage';
import type {
  EndedRun,
  RepositoryRuns,
  RunningNow,
} from './types/repositoryRuns';

/** What can be asked for about a run. */
export type RunWord = 'cancel' | 'force-stop' | 'open-terminal';
type RunMessage = Extract<PageMessage, { readonly kind: RunWord }>;
type Outcome = 'done' | HostRefusal;

const { noRun, noShellForm } = HOST_REFUSAL;

/** Opens a terminal with the command that a run left to it. */
const openTerminal = (
  { terminal, worktree }: EndedRun,
  window: HostWindow,
): Outcome => {
  if (terminal?.command === undefined) {
    return terminal === undefined ? noRun : noShellForm;
  }
  window.openTerminal(worktree.root, terminal.command);
  return 'done';
};

/** Tells a run that goes on to end. */
const end = (
  { controls }: RunningNow,
  message: Exclude<RunMessage, { readonly kind: 'open-terminal' }>,
): boolean =>
  message.kind === 'cancel'
    ? controls.cancel()
    : controls.forceStop(message.step);

/** Does what the page asked for about a run that goes on, or that ended, and gives the answer. */
export function askAboutRun(
  { ended, running }: Pick<RepositoryRuns, 'ended' | 'running'>,
  message: RunMessage,
  window: HostWindow,
): HostMessage {
  const { request, run } = message;
  let outcome: Outcome = noRun;
  if (message.kind === 'open-terminal') {
    const asked = ended.get(run);
    outcome = asked ? openTerminal(asked, window) : noRun;
  } else if (running?.number === run && end(running, message)) {
    outcome = 'done';
  }
  return outcome === 'done'
    ? { kind: 'done', request }
    : { kind: 'refused', request, reason: outcome };
}
