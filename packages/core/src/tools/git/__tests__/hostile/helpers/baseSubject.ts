import { baseRepository } from './baseRepository';
import type { EventSubject } from './hostileEvents';

/** The base repository as an event subject that blames F. */
export function baseSubject(): EventSubject {
  const { repository } = baseRepository();
  return { repository, file: 'F', dispose: () => repository.dispose() };
}
