import type { CursorLine } from '#vscode/features/blame';
import type { Subject } from '../../types/subject';

/** Tells what the line of the cursor is about, with the place that a commit has the line at. */
export function subjectAt(cursor: CursorLine | undefined): Subject {
  const { origin, standing } = cursor ?? {};
  if (standing?.kind !== 'commit' || origin === undefined) {
    return standing ?? { kind: 'none' };
  }
  const path = Buffer.from(origin.path).toString('utf8');
  return { ...standing, place: { path, line: origin.line } };
}
