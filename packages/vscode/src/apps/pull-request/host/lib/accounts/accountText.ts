import { ownName } from '#vscode/tools/commit-facts';
import { cleanText } from '@plumbline/core/tools/safe-text';
import { isSameAccount } from './isSameAccount';

/**
 * Writes the name of an account as it is shown, marked when it is the user's own. It is for the screen alone: with the mark it
 * is no account any more.
 * @param viewer - The account of the user.
 */
export const accountText = (account: string, viewer: string): string =>
  isSameAccount(account, viewer)
    ? ownName(cleanText(account))
    : cleanText(account);
