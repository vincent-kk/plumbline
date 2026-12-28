import type { TypedCommand } from '../../types/answer';
import { powershellText } from './powershellWord';
import { typedCommand } from './typedCommand';

/**
 * Writes the command that removes files, for the user to start.
 * @param files - Whole paths.
 */
export const removeCommand = (files: readonly string[]): TypedCommand => ({
  ...typedCommand(['rm', ...files]),
  // Its `rm` takes several files only in one word, and brackets in a name for a pattern.
  powershell: `Remove-Item -LiteralPath ${files.map(powershellText).join(',')}`,
});
