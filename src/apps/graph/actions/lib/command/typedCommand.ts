import type { TypedCommand } from '../../types/answer';
import { posixWord } from './posixWord';
import { powershellWord } from './powershellWord';

/** What older versions of PowerShell do not pass on to a program as it is. */
const LOST_IN_POWERSHELL = /^$|"|\\$/;

/**
 * Writes a command so that it can be pasted into a terminal, whatever its words hold.
 * @param argv - The program and its words.
 */
export function typedCommand(argv: readonly string[]): TypedCommand {
  const joined = (written: (word: string) => string) =>
    argv.map((word) => written(word)).join(' ');
  const isPassedOn = !argv.some((word) => LOST_IN_POWERSHELL.test(word));
  return {
    argv,
    posix: joined(posixWord),
    ...(isPassedOn && { powershell: joined(powershellWord) }),
  };
}
