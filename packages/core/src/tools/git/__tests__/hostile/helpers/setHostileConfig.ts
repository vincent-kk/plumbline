import type { EventSubject, Pass } from './hostileEvents';

/**
 * @param pass - Only the repo pass writes keys; the global pass has them in its file.
 * @param keys - Configuration keys and values.
 */
export function setHostileConfig(
  subject: EventSubject,
  pass: Pass,
  keys: Readonly<Record<string, string>>,
): void {
  if (pass === 'repo') {
    for (const [key, value] of Object.entries(keys)) {
      subject.repository.run(['config', key, value]);
    }
  }
}
