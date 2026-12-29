import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { PageMessage } from '../../types/pageMessage';
import { CHOICE_READERS } from './choiceReaders';
import { FIELD, SAID } from './fields';
import { INPUT_READERS } from './inputReaders';
import { oneOf, type Reader, shape } from '#vscode/tools/page-messages';

const isOperation = (name: unknown): name is OperationName =>
  typeof name === 'string' && Object.hasOwn(INPUT_READERS, name);

/** Reads a message about an operation, by the readers of that one. */
export const readOperationMessage =
  (kind: 'preview' | 'run', name: unknown): Reader<PageMessage> =>
  (value) => {
    if (!isOperation(name)) {
      return undefined;
    }
    const operation = oneOf(name);
    const reader =
      kind === 'preview'
        ? shape({
            ...{ ...SAID, kind: oneOf(kind), operation, graph: FIELD.given },
            input: INPUT_READERS[name],
          })
        : shape({
            ...{ ...SAID, kind: oneOf(kind), operation, preview: FIELD.given },
            choice: CHOICE_READERS[name],
          });
    // The tables give the reader that belongs to the name, which the type of a union cannot tell.
    return (reader as Reader<PageMessage>)(value);
  };
