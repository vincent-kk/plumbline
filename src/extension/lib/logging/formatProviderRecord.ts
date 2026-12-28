import { nameInLog } from './nameInLog';

/**
 * Formats the log line of whom a program asks for a commit message, by the name in its settings. No text, account or address
 * enters it (card `sh-12`).
 * @param program - Such as `codex`.
 * @returns For example `2026-12-22T03:00:00.000Z codex provider=openai`.
 */
export const formatProviderRecord = (
  at: Date,
  program: string,
  name: string,
): string => `${at.toISOString()} ${program} provider=${nameInLog(name)}`;
