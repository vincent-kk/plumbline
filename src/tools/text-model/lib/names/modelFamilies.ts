import type { ModelChoice } from '../../types/textModel';
import { newestOf } from './newestOf';
import { readName } from './readName';

/** A family of models, by which its newest one is asked for. */
export interface ModelFamily extends Pick<ModelChoice, 'efforts'> {
  /** What the settings name it by, such as `opus`. */
  readonly name: string;
  /** What it is called for people, such as `Opus`. */
  readonly label: string;
  /** Its newest model for people, such as `Opus 5.6`; missing where nobody says which one that is. */
  readonly newest?: string;
}

/** Tells the families of models in the order of the list; a model whose name tells none is in none. */
export function modelFamilies(
  models: readonly ModelChoice[],
): readonly ModelFamily[] {
  const families = new Map<string, ModelFamily>();
  for (const model of models) {
    const family = model.isFamily
      ? model.name
      : readName(model.resolved ?? model.name)?.family;
    if (family === undefined || families.has(family)) {
      continue;
    }
    // Whoever names a family by itself also decides which model that is.
    const { efforts, name, resolved } =
      models.find((one) => one.isFamily && one.name === family) ??
      newestOf(models, { family }) ??
      model;
    const version = readName(resolved ?? name)?.version.join('.');
    const label = family.charAt(0).toUpperCase() + family.slice(1);
    families.set(family, {
      ...{ name: family, label },
      ...(version !== undefined && { newest: `${label} ${version}` }),
      ...(efforts !== undefined && { efforts }),
    });
  }
  return [...families.values()];
}
