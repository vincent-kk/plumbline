import { shortId } from '#vscode/tools/commit-facts';
import type { DocumentRecord } from '../../types/documentRecord';
import type { BlameSnapshot } from '../../types/blameSnapshot';
import { currentStatus } from '../status/currentStatus';

/** Tells what the item of the status bar has to say of a document: a note of its answer, or a status. */
const statusOf = (record: DocumentRecord) => {
  const text = currentStatus(record)?.text;
  const isNote = record.status === undefined && record.answer !== undefined;
  return {
    status: isNote ? undefined : text?.text,
    note: isNote ? text?.text : undefined,
    ...(text && { statusIcon: text.icon }),
  };
};

/**
 * Builds the test snapshot of the open documents' records and the store's counters.
 * @returns A new snapshot; the rechecks array is the store's own, read-only.
 */
export function snapshotDocuments(
  records: ReadonlyMap<string, DocumentRecord>,
  counters: Omit<BlameSnapshot, 'documents'>,
): BlameSnapshot {
  return {
    ...counters,
    documents: [...records].map(([uri, record]) => ({
      uri,
      source: record.answer?.source,
      lineEndText: record.lineEnd?.text,
      decorations: record.decorationRanges ?? 0,
      ...statusOf(record),
      firstTextMs: record.firstTextMs,
      head: record.head,
      lineEnd: record.lineEnd?.line,
      fileBlame: record.fileBlame,
      commitColumn: record.commitColumn && {
        ...record.commitColumn,
        lines: record.commitColumn.lines.map(
          ({ end, start }) => [start, end] as const,
        ),
      },
      lineCommits: record.answer?.blame.groups
        .map(
          (group) =>
            `${group.finalLine}+${group.count}:${shortId(group.commit)}`,
        )
        .join(' '),
      arrivedLines: record.arrived?.reduce(
        (sum, group) => sum + group.count,
        0,
      ),
    })),
  };
}
