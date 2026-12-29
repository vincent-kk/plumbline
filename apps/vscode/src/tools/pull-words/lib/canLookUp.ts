import type { Circumstance, PullTrace } from '@plumbline/core/tools/pr-trace';

/** The circumstances in which asking GitHub again does nothing: it runs, or nobody can be asked. */
const POINTLESS: readonly Circumstance[] = [
  'looking-up',
  'remote-undecided',
  'host-undecided',
  'unsupported-host',
];

/** Tells whether asking GitHub about the commit again may change the answer. */
export function canLookUp(trace: PullTrace): boolean {
  const { grade, circumstance, limitedUntil } = trace;
  return (
    grade !== 'confirmed' &&
    limitedUntil === undefined &&
    (circumstance === undefined || !POINTLESS.includes(circumstance))
  );
}
