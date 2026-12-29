import type { GraphOperation } from '#core/features/graph/data';
import type { EndableOperation } from '../../types/endableOperation';
import type { FactReader } from '../../types/operationSpec';
import { refuse } from '../engine/refuse';

const NOT_HERE: Readonly<
  Record<Exclude<GraphOperation, EndableOperation>, true>
> = { am: true, bisect: true };

const isEndable = (operation: GraphOperation): operation is EndableOperation =>
  !Object.hasOwn(NOT_HERE, operation);

/** Gives what git is in the middle of, with what is not committed, or refuses when it is nothing that is ended here. */
export async function pendingFacts(read: FactReader) {
  const { operation = refuse('no-operation') } = await read.common();
  return {
    operation: isEndable(operation)
      ? operation
      : refuse('unsupported-operation'),
    changes: await read.changes(),
  };
}
