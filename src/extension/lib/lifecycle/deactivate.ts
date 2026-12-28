import { workToEnd } from './workToEnd';

/**
 * Stops the extension. Everything activation registers sits on the context's
 * `subscriptions`, which VS Code disposes itself.
 * @returns Resolves when no operation changes a repository any more. VS Code waits for that some seconds before
 *   it ends the process, and git ends with it: a rebase would be left halfway.
 */
export function deactivate(): Promise<void> {
  return workToEnd();
}
