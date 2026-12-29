import { nameInLog } from './nameInLog';

/**
 * Formats the log line of which model writes a commit message, since the settings can name a family of them. No text or key
 * enters it (card `sh-12`).
 * @param writer - Who was asked, such as `codex`.
 * @param name - As they gave it.
 * @returns For example `2026-12-22T03:00:00.000Z codex model=gpt-6.3-astra`.
 */
export const formatModelRecord = (
  at: Date,
  writer: string,
  name: string,
): string => `${at.toISOString()} ${writer} model=${nameInLog(name)}`;
