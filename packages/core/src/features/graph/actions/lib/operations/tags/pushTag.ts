import { REF_FOLDER } from '#core/features/graph/data';
import type { OperationSpec } from '#core/features/graph/actions/types/operationSpec';
import { refuse } from '../../engine/refuse';
import { remoteNamed } from '../../facts/remoteNamed';
import { pushWords } from '../../command/pushWords';

/** Pushes a tag; a remote that has another one of the name refuses it. */
export const pushTag: OperationSpec<'push-tag'> = {
  needsRest: false,
  canConflict: false,
  facts: async (read, { tag, remote }) => {
    const found = (await read.refs()).tags.find(({ name }) => name === tag);
    await remoteNamed(read, remote);
    const { commit } = found ?? refuse('not-found');
    return { commit };
  },
  run: async (steps, { input: { tag, remote } }) => {
    const ref = `${REF_FOLDER.tags}${tag}`;
    const call = { form: 'push', remote, from: ref, to: ref } as const;
    const typed = pushWords(remote, ref, ref);
    const pushed = await steps.push('remote', call, typed);
    return { pushed };
  },
};
