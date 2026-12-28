import type { ModelChoice } from '../../types/textModel';
import { fieldsOf } from '../program/createLines';

/** Reads the models that `codex` offers, those with a name, and puts its usual one first. */
export function readCodexModels(
  models: readonly unknown[],
): readonly ModelChoice[] {
  const read = models.map(fieldsOf).filter(({ hidden }) => hidden !== true);
  const usual = read.filter(({ isDefault }) => isDefault === true);
  const others = read.filter(({ isDefault }) => isDefault !== true);
  return [...usual, ...others].flatMap(
    ({ displayName, model, supportedReasoningEfforts: efforts }) =>
      typeof model !== 'string' || model === ''
        ? []
        : [
            {
              name: model,
              label: typeof displayName === 'string' ? displayName : model,
              efforts: (Array.isArray(efforts) ? efforts : [])
                .map((one: unknown) => fieldsOf(one).reasoningEffort)
                .filter((word) => typeof word === 'string'),
            },
          ],
  );
}
