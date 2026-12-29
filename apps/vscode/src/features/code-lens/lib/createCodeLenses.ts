import type * as vscode from 'vscode';
import type { Blamed } from '#vscode/features/blame';
import type { CodeLensDependencies } from '../types/codeLensDependencies';
import { createPullSlots, type PullSlots } from './pulls/createPullSlots';
import { createCodeLensProvider } from './createCodeLensProvider';

/** The code lenses of functions (cards `len-18`, `len-25`). */
export interface CodeLenses
  extends
    vscode.Disposable,
    ReturnType<typeof createCodeLensProvider>,
    Pick<PullSlots, 'commitsOf'> {}

/**
 * Creates them.
 * @param blamed - Gives what is known of an open document.
 * @param onCommits - Called when `commitsOf` gives other commits than before.
 */
export function createCodeLenses(
  deps: Parameters<typeof createCodeLensProvider>[0] &
    Pick<CodeLensDependencies, 'pullRequests'>,
  blamed: Pick<Blamed, 'documentOf'>,
  onCommits: () => void,
): CodeLenses {
  const slots = createPullSlots(deps, onCommits, () => provider.refresh());
  const provider = createCodeLensProvider(deps, blamed, slots);
  return {
    ...provider,
    commitsOf: slots.commitsOf,
    close: (uri) => {
      slots.close(uri);
      provider.close(uri);
    },
    dispose: () => {
      slots.dispose();
      provider.dispose();
    },
  };
}
