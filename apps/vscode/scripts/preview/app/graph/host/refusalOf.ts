import type {
  OperationName,
  Refusal,
} from '@plumbline/core/features/graph/actions';
import type { MadeUpRepository } from '../data/madeUpRepository';
import type { Asked } from './asked';

/**
 * Tells why the product would not even ask about an operation on this repository.
 * @returns Nothing when it asks.
 */
export function refusalOf(
  operation: OperationName,
  asked: Asked,
  repository: MadeUpRepository,
): Refusal | undefined {
  const { refs } = repository;
  const isTaken = refs.branches.some(({ name }) => name === asked.text);
  if (operation === 'create-branch' && isTaken) {
    return { kind: 'refused', reason: 'name-taken' };
  }
  const isThere = refs.branches.some(({ ref }) => ref === asked.ref);
  if (operation === 'switch-branch' && !isThere) {
    return { kind: 'refused', reason: 'not-found' };
  }
  return undefined;
}
