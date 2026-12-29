import type { OperationName } from '@plumbline/core/features/graph/actions';
import type { AskedChoices, AskedInputs } from '../../types/asked';
import type { Confirmation } from '../../types/confirmation';
import type { NameOf } from '../../types/nameOf';
import { named } from '../words/named';
import { namesakeCreation } from './parts/namesakeCreation';

/** The operations that make a name, which is asked for before anything is read. */
type NamedOperation = {
  readonly [N in OperationName]: AskedInputs[N] extends {
    readonly name: string;
  }
    ? N
    : never;
}[OperationName];

type Question<N extends OperationName> = (
  input: AskedInputs[N],
  nameOf: NameOf,
) => Confirmation<AskedInputs[N], AskedChoices[N]>;

const PLAIN = { changes: [], options: [] };

/** Makes the question for the name. What git finds wrong with it is told in the same place. */
export const NAME_QUESTIONS: {
  readonly [N in OperationName]?: Question<N>;
} = {
  'track-branch': (input) => ({
    ...PLAIN,
    title: `Switch to ${named(input.ref)}`,
    changes: ['Creates a branch here that follows it, and switches to it'],
    ...(input.namesake && namesakeCreation(input.namesake)),
    field: {
      ...{ label: 'Name', value: input.name, most: 'nameMax' },
      write: (name) => ({ ...input, name }),
    },
    action: 'Switch',
  }),
  'create-branch': (input, nameOf) => ({
    ...PLAIN,
    title: `Create a branch at ${nameOf(input.commit)}`,
    options: [{ choice: { switchesToIt: true }, label: 'Switch to it' }],
    field: {
      ...{ label: 'Name', value: input.name, most: 'nameMax' },
      write: (name) => ({ ...input, name }),
    },
    action: 'Create',
  }),
  'rename-branch': (input) => ({
    ...PLAIN,
    title: `Rename ${named(input.ref)}`,
    changes: ['The branch on a remote keeps its name'],
    field: {
      ...{ label: 'New name', value: input.name, most: 'nameMax' },
      write: (name) => ({ ...input, name }),
    },
    action: 'Rename',
  }),
  'create-tag': (input, nameOf) => ({
    ...PLAIN,
    title: `Create a tag at ${nameOf(input.commit)}`,
    field: {
      ...{ label: 'Name', value: input.name, most: 'nameMax' },
      write: (name) => ({ ...input, name }),
    },
    action: 'Create',
  }),
  'branch-from-stash': (input) => ({
    ...PLAIN,
    title: 'Create a branch from the stash',
    changes: [
      'Begins where the stash was made, applies it, and drops it when it fits',
    ],
    field: {
      ...{ label: 'Name', value: input.name, most: 'nameMax' },
      write: (name) => ({ ...input, name }),
    },
    action: 'Create',
  }),
} satisfies { readonly [N in NamedOperation]: Question<N> };
