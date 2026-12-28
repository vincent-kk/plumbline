import { PULL_TEXT } from '../constants/pullText';
import type { ShownPull } from './shownPulls';

type StateLook = (typeof PULL_TEXT.states)[keyof typeof PULL_TEXT.states];

/**
 * Gives the icon of a pull request by its state, with the theme color of that.
 * @param unknownIcon - That of its grade, for one of which only the number was found; it has no color.
 */
export function pullIcon<Unknown extends string>(
  { state }: Pick<ShownPull, 'state'>,
  unknownIcon: Unknown,
): { readonly icon: Unknown | StateLook['icon']; readonly color?: string } {
  return state === undefined ? { icon: unknownIcon } : PULL_TEXT.states[state];
}
