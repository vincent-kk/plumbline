import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { requireFreeName } from '../../facts/requireFreeName';

/** Makes a tag at a commit, an annotated one when it has a message. */
export const createTag: OperationSpec<'create-tag'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { name }) => {
    requireFreeName(name, (await read.refs()).tags);
    return {};
  },
  run: async (steps, { input: { name, commit, message } }) => {
    const words = message === undefined ? {} : { message };
    const call = {
      form: 'tag-create',
      newName: name,
      id: commit,
      ...words,
    } as const;
    await steps.run('local', call);
    return {};
  },
};
