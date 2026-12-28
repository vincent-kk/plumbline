import type { ChildProcess } from 'node:child_process';

/** The processes that the system was asked to end here, for as long as somebody holds them. */
const ended = new WeakSet<object>();

/** Remembers one that is ended by force. */
export const markEnded = (child: Pick<ChildProcess, 'pid'>): void =>
  void ended.add(child);

/** Tells whether it was. */
export const isMarkedEnded = (child: Pick<ChildProcess, 'pid'>): boolean =>
  ended.has(child);
