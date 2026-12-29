import { REF_FOLDER } from '#core/features/graph/data';
import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { pushWords } from '../../command/pushWords';
import { remoteNamed } from '../../facts/remoteNamed';
import { deleteTag } from './deleteTag';

/**
 * Deletes a tag on a remote, while it is the one that is here. The tag has to be here, since
 * nothing else is known of the other one before it is gone.
 */
export const deleteRemoteTag: OperationSpec<'delete-remote-tag'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { tag, remote }) => {
    await remoteNamed(read, remote);
    return { ...(await deleteTag.facts(read, { tag })) };
  },
  run: async (steps, { input: { tag, remote }, facts: { object } }) => {
    const ref = `${REF_FOLDER.tags}${tag}`;
    const pushed = await steps.push(
      'remote',
      { form: 'push-delete', remote, ref, expected: object },
      pushWords(remote, '', ref),
    );
    return { removed: object, pushed };
  },
};
