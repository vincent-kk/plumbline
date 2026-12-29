import { cleanText } from '@plumbline/core/tools/safe-text';
import { inQuotes } from './inQuotes';

/** Writes a title, a message or an address of somebody else in a sentence. */
export const quoted = (text: string): string => inQuotes(cleanText(text));
