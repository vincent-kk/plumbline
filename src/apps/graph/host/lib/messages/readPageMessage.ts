import type { PageMessage } from '../../types/pageMessage';
import { MESSAGE_READERS } from './messageReaders';
import { readOperationMessage } from './readOperationMessage';

/**
 * Reads what the page said, by its shape and its limits, into a new object that has nothing else.
 * Whether what it names was shown is not known here.
 * @returns Nothing for a message that the page may not send.
 */
export function readPageMessage(value: unknown): PageMessage | undefined {
  if (typeof value !== 'object' || value === null || !('kind' in value)) {
    return undefined;
  }
  const { kind } = value;
  if (kind === 'preview' || kind === 'run') {
    const operation = 'operation' in value ? value.operation : undefined;
    return readOperationMessage(kind, operation)(value)?.value;
  }
  const readers = new Map(Object.entries(MESSAGE_READERS));
  return typeof kind === 'string'
    ? readers.get(kind)?.(value)?.value
    : undefined;
}
