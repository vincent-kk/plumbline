import type { TypedCommand } from '@plumbline/core/features/graph/actions';
import { shellKind, type SystemKind } from '@plumbline/core/tools/platform';

/** A line feed would start the command, and other letters like it do what nobody reads. */
const UNREADABLE = /\p{Cc}/u;

/** All that `cmd` reads as it is. It knows no quotes that keep it from reading a name, such as `a&b`, as a command. */
const PLAIN_TO_CMD = /^[\w +=:./-]+$/;

/**
 * Gives a command as the shell of the user reads it.
 * @param shell - The path of its program; one that is not known counts as the usual one of the system.
 * @returns Nothing when that shell cannot be given these words.
 */
export function shellCommand(
  typed: TypedCommand,
  shell: string,
  kind: SystemKind,
): string | undefined {
  const reader = shellKind(shell, kind);
  const command = typed[reader === 'cmd' ? 'powershell' : reader];
  const isRead =
    command !== undefined &&
    !UNREADABLE.test(command) &&
    (reader !== 'cmd' || PLAIN_TO_CMD.test(command));
  return isRead ? command : undefined;
}
