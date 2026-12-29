import type { Sha } from '@plumbline/tools/git';
import type { StepRunner } from '../../types/operationSpec';
import type { StepName } from '../../types/stepName';
import { droppedId } from './droppedId';
import { stashPlace } from './stashPlace';

/**
 * Drops a stash and tells which one is really gone: git knows it by its place only, and another
 * program can change the list at any moment.
 * @param name - The name of the step.
 */
export async function droppedStash(
  steps: StepRunner,
  name: StepName,
  stash: Sha,
): Promise<{ readonly removed: Sha }> {
  const { index } = stashPlace(await steps.refs(), stash);
  const stdout = await steps.run(name, { form: 'stash-drop', index });
  return { removed: droppedId(stdout) ?? stash };
}
