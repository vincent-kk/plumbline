import { cleanText } from './cleanText';

/** What makes a link of the words before it: VS Code draws `[words](address)` in a message as one. */
const LINK = /\]\(/g;

/** Makes a text ready for a message of VS Code. A link to a command would run what somebody else wrote. */
export const messageText = (text: string): string =>
  cleanText(text).replace(LINK, '] (');
