import { ACTS } from '../../piece/constants/acts';
import type { ActName, PageMessage } from '../../types/pageMessage';

/** Reads what the page said, refusing anything that is not an act it may name. */
export function readPageMessage(value: unknown): PageMessage | undefined {
  if (typeof value !== 'object' || value === null || !('kind' in value)) {
    return undefined;
  }
  if (value.kind === 'ready') {
    return { kind: 'ready' };
  }
  const name = 'name' in value ? value.name : undefined;
  const key = 'key' in value ? value.key : undefined;
  const at = 'at' in value ? value.at : undefined;
  if (
    value.kind !== 'act' ||
    !ACTS.includes(name as ActName) ||
    typeof key !== 'string' ||
    (at !== undefined && !Number.isInteger(at))
  ) {
    return undefined;
  }
  return {
    kind: 'act',
    name: name as ActName,
    key,
    ...(typeof at === 'number' && { at }),
  };
}
