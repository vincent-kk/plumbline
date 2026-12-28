import type { ModelChoice } from '../../types/textModel';
import type { AskedModel } from './readAsked';
import { compareVersions } from './compareVersions';
import { readName, type ReadName } from './readName';

/** More than 0 when the first one is to be taken: the newer version, then the name without a date, then the later date. */
const compare = (one: ReadName, other: ReadName) =>
  compareVersions(one.version, other.version) ||
  Number(one.date === '') - Number(other.date === '') ||
  Number(one.date > other.date) - Number(one.date < other.date);

/** Finds the newest model of a family, or that of a version of it. */
export function newestOf(
  models: readonly ModelChoice[],
  { family, version }: AskedModel,
): ModelChoice | undefined {
  let newest: { model: ModelChoice; read: ReadName } | undefined;
  for (const model of models) {
    const read = readName(model.resolved ?? model.name);
    if (
      read?.family === family &&
      (version === undefined || compareVersions(read.version, version) === 0) &&
      (newest === undefined || compare(read, newest.read) > 0)
    ) {
      newest = { model, read };
    }
  }
  return newest?.model;
}
