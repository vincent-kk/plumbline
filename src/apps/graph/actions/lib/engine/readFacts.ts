import type { FactReader, OperationSpec } from '../../types/operationSpec';
import type { OperationName, Operations } from '../../types/operations';
import { requireRest } from './requireRest';

/**
 * Reads the facts of an operation, for its preview and again before its run.
 * @throws Refused when it can do nothing, and GitRunError when git fails.
 */
export async function readFacts<N extends OperationName>(
  spec: OperationSpec<N>,
  read: FactReader,
  input: Operations[N]['input'],
): Promise<Operations[N]['facts']> {
  const common = await read.common();
  if (spec.needsRest) {
    requireRest(common);
  }
  return { ...common, ...(await spec.facts(read, input)) };
}
