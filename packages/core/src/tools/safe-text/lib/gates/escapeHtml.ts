import type { Html } from '../../types/html';

/**
 * Makes a plain text safe inside an element and inside a quoted attribute. The signs are written by
 * their numbers, a control character as a space.
 */
export const escapeHtml = (text: string): Html =>
  text
    .replace(/\p{Cc}/gu, ' ')
    .replace(/[&<>"'`=]/g, (sign) => `&#${sign.charCodeAt(0)};`) as Html;
