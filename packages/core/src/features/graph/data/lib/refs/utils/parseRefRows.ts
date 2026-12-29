import { readRecords } from '#core/tools/git';
import { REF_FIELD_COUNT } from '#core/features/graph/data/constants/refFormat';
import type { RefRow } from '#core/features/graph/data/types/refRow';

/** Reads what `for-each-ref` printed with `REF_FORMAT`. */
export function parseRefRows(output: Uint8Array): RefRow[] {
  return readRecords(output, REF_FIELD_COUNT).map((fields) => {
    const [
      ref = '',
      type = '',
      id = '',
      targetType = '',
      targetId = '',
      committedAt = '',
      upstream = '',
      upstreamRemote = '',
      upstreamThere = '',
      push = '',
      pushRemote = '',
      pushThere = '',
      symref = '',
      isHead = '',
      worktree = '',
    ] = fields;
    return {
      // The line end after each row is the beginning of the next one's first field.
      ref: ref.trimStart(),
      ...{ type, id, targetType, targetId, committedAt },
      ...{ upstream, upstreamRemote, upstreamThere },
      ...{ push, pushRemote, pushThere, symref, isHead, worktree },
    };
  });
}
