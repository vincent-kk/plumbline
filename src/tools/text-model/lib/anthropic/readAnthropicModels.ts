import { EFFORT_ORDER } from '../../constants/servers';
import type { ModelChoice } from '../../types/textModel';
import { fieldsOf } from '../program/createLines';

/** The place of an effort; one that is not known comes last. */
const placeOf = (effort: string) =>
  (EFFORT_ORDER.indexOf(effort) + EFFORT_ORDER.length + 1) %
  (EFFORT_ORDER.length + 1);

/** Reads the efforts that a model takes; nothing where the server does not say. */
function effortsOf(capabilities: unknown): readonly string[] | undefined {
  const { effort } = fieldsOf(capabilities);
  const { supported, ...levels } = fieldsOf(effort);
  return typeof supported !== 'boolean'
    ? undefined
    : Object.keys(supported ? levels : {})
        .filter((level) => fieldsOf(levels[level]).supported === true)
        .sort((one, other) => placeOf(one) - placeOf(other));
}

/** Reads the models that Anthropic's server offers, those with a name, in its order, which begins with the newest. */
export const readAnthropicModels = (
  models: readonly unknown[],
): readonly ModelChoice[] =>
  models.map(fieldsOf).flatMap(({ capabilities, display_name: label, id }) => {
    const efforts = effortsOf(capabilities);
    return typeof id !== 'string' || id === ''
      ? []
      : [
          {
            ...{ name: id, label: typeof label === 'string' ? label : id },
            ...(efforts !== undefined && { efforts }),
          },
        ];
  });
