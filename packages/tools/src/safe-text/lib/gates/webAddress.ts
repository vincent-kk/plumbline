import type { Html } from '../../types/html';
import { escapeHtml } from './escapeHtml';

/**
 * Makes an address safe as the target of a link.
 * @returns `undefined` for anything but an address of the web, such as one that runs a command.
 */
export const webAddress = (address: string): Html | undefined =>
  /^https?:\/\/[^/]/i.test(address) ? escapeHtml(address) : undefined;
