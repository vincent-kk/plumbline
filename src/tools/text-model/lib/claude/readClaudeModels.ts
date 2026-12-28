import { CLAUDE_USUAL } from '../../constants/claude';
import type { ModelChoice } from '../../types/textModel';
import { readName } from '../names/readName';
import { fieldsOf } from '../program/createLines';

/**
 * Tells whether a name is that of a family, for which `claude` takes the newest model by itself. Its other words, such as the
 * one for the usual model, stand for a model of another name.
 */
const isFamily = (name: string, resolved: string | undefined) =>
  /^[a-z]+$/.test(name) &&
  name !== CLAUDE_USUAL &&
  [undefined, name].includes(readName(resolved ?? '')?.family);

/**
 * Reads the models that `claude` offers.
 * @param models - The field of its answer.
 * @returns Those with a name, in its order, which begins with the usual one.
 */
export const readClaudeModels = (models: unknown): readonly ModelChoice[] =>
  (Array.isArray(models) ? models : []).flatMap((one: unknown) => {
    const fields = fieldsOf(one);
    const { displayName, supportedEffortLevels, supportsEffort, value } =
      fields;
    if (typeof value !== 'string' || value === '') {
      return [];
    }
    const efforts = Array.isArray(supportedEffortLevels)
      ? supportedEffortLevels.filter((word) => typeof word === 'string')
      : [];
    // An older `claude` does not tell it.
    const resolved =
      typeof fields.resolvedModel === 'string'
        ? fields.resolvedModel
        : undefined;
    return [
      {
        name: value,
        label: typeof displayName === 'string' ? displayName : value,
        efforts: supportsEffort === true ? efforts : [],
        ...(isFamily(value, resolved) && { isFamily: true as const }),
        ...(resolved !== undefined && { resolved }),
      },
    ];
  });
