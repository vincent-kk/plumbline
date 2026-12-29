import { REF_FOLDER } from '#core/features/graph/data';
import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';

/** Deletes a tag here; it stays where it was pushed to. */
export const deleteTag: OperationSpec<'delete-tag'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { tag }) => {
    const found = (await read.refs()).tags.find(({ name }) => name === tag);
    const { commit } = found ?? refuse('not-found');
    return { commit, object: await read.objectOf(`${REF_FOLDER.tags}${tag}`) };
  },
  run: async (steps, { input: { tag }, facts }) => {
    await steps.run('local', { form: 'tag-delete', name: tag });
    return { removed: facts.object };
  },
};
