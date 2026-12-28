import { F_EDITS } from './baseRepository';
import { baseSubject } from './baseSubject';
import { fileText } from './fileText';
import type { EventSubject } from './hostileEvents';
import { numberedLines } from './numberedLines';

/** The base repository plus c6, which reformats lines 10 to 12 of F. */
export function reformattedSubject(): EventSubject {
  const subject = baseSubject();
  const lines = numberedLines();
  subject.repository.write(
    'F',
    fileText(lines, {
      ...F_EDITS,
      10: 'line 10 original;',
      11: 'line 11 original;',
      12: 'line 12 original;',
    }),
  );
  return {
    ...subject,
    reformat: subject.repository.commit('c6 reformat lines 10-12'),
  };
}
