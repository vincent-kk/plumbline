import type { ChildProcess } from 'node:child_process';
import { systemKind } from '../system/systemKind';
import { signalGroup } from './group/signalGroup';
import { isRunning } from './windows/isRunning';

/**
 * Tells whether a process or one that it started is left. Do not ask again once none is.
 * @param child - A process that was started with `ownGroup`. Windows tells only of itself.
 */
export const isTreeAlive = (child: ChildProcess): boolean =>
  systemKind() === 'windows' ? isRunning(child) : signalGroup(child, 0);
