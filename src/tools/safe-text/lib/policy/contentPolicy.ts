import type { Html } from '../../types/html';
import { escapeHtml } from '../gates/escapeHtml';
import { nameToken } from '../gates/nameToken';
import { piece } from '../gates/piece';

/** What a page may load. */
export interface PolicyPlaces {
  /** Lets only the style and the script of this page work. */
  readonly nonce: string;
  /** Where VS Code serves the files of the extension from. */
  readonly cspSource: string;
}

/** Writes the content security policy of a page: what it does not name is not loaded, an image of any server included. */
export function contentPolicy(places: PolicyPlaces): Html {
  const nonce = nameToken(places.nonce);
  return piece`default-src 'none'; base-uri 'none'; form-action 'none'; img-src data:; font-src ${escapeHtml(places.cspSource)}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'`;
}
