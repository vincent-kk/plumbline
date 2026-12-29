import { createHash } from 'node:crypto';

const BYTE_ORDER_MARK = 0xfeff;

/**
 * Gives the same mark for two texts whose lines are the same. A byte order mark and the kind of the line ends are not
 * part of it, since VS Code leaves out the one and makes the others the same.
 */
export function markOfText(text: string): string {
  const start = text.charCodeAt(0) === BYTE_ORDER_MARK ? 1 : 0;
  const lines = text.slice(start).replaceAll('\r\n', '\n');
  return createHash('sha256').update(lines).digest('hex');
}
