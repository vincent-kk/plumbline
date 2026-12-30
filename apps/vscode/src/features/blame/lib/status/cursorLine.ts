import { isUncommitted } from '@plumbline/tools/blame-engine';
import type { CursorLine, LineStanding } from '../../types/cursorLine';
import type { DocumentRecord } from '../../types/documentRecord';
import { resolveTarget, type ActionTarget } from '../commands/resolveTarget';
import { whyNoCommit } from '../commands/whyNoCommit';
import { shownFileEditor } from '../documents/utils/shownFileEditor';
import { blameState } from '../rules/blameState';
import { lineOrigin } from '@plumbline/tools/blame-engine/history';

function standingOf(target: ActionTarget): LineStanding {
  const { document, group, record } = target;
  const state = blameState(record, document.isDirty);
  if (state.kind === 'status') {
    return { kind: 'status', status: state.status };
  }
  if (group === undefined) {
    const isToCome =
      state.kind === 'waiting' ||
      (state.kind === 'table' && record.answer === undefined);
    return isToCome
      ? { kind: 'running' }
      : { kind: 'without', why: whyNoCommit(target, record) };
  }
  const { commit, ignored } = group;
  const { worktree } = record.file;
  return isUncommitted(commit)
    ? { kind: 'uncommitted' }
    : {
        ...{ kind: 'commit', worktree, commit },
        isIgnored: ignored === true,
        isCloneEnd: record.cut?.has(commit) === true,
      };
}

/**
 * Tells what the cursor is on in the active or a shown file editor. A version in a comparison is none: what is told beside the
 * editor would else change under a user who opened the comparison from there.
 * @param records - The open documents' records, by URI.
 */
export function cursorLine(
  records: ReadonlyMap<string, DocumentRecord>,
): CursorLine | undefined {
  const target = resolveTarget(records, undefined, shownFileEditor);
  if (target === undefined) {
    return undefined;
  }
  const { document, group, line, record } = target;
  const { file, head } = record;
  return {
    ...{ uri: document.uri.toString(), line, file },
    ...(head !== undefined && { head }),
    standing: standingOf(target),
    ...(group && { origin: lineOrigin(file.path, group, line + 1) }),
  };
}
