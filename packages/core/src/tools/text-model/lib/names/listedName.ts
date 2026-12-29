import type { Result } from '#core/tools/git';
import type { NameShape } from '../../types/nameShape';
import type { ModelChoice, ModelFailure } from '../../types/textModel';
import { readAsked } from './readAsked';
import { resolveName } from './resolveName';

/**
 * Finds the whole name of a model right before it is asked, so that a new one of its family is taken without a change of
 * the settings. A whole name needs no list.
 * @param list - Lists the models that there are.
 * @returns The name, or why there is no list: no other model is taken then.
 */
export async function listedName(
  asked: string,
  shape: NameShape,
  list: () => Promise<Result<readonly ModelChoice[], ModelFailure>>,
): Promise<Result<string, ModelFailure>> {
  if (readAsked(asked) === undefined) {
    return { ok: true, value: asked };
  }
  const listed = await list();
  return listed.ok
    ? { ok: true, value: resolveName(asked, shape, listed.value) }
    : listed;
}
