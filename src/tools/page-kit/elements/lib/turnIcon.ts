import { ANSWER_MS } from '../../constants/answerTimes';
import type { IconName } from '../../constants/glyphs';
import type { Turning } from '../../types/turning';
import { icon } from './element';

/**
 * Lets the icon of a button tell how what it began stands. The button keeps its name and its place.
 * @param turnsItself - Whether its own icon turns, as an arrow in a circle does, and not another one in its place.
 * @returns Shows it; without a state the icon is the button's own again.
 */
export function turnIcon(
  button: HTMLElement,
  own: IconName,
  turnsItself = false,
): (state?: Turning) => void {
  let shown = button.querySelector('.codicon');
  let timer: number | undefined;
  const show = (name: IconName, look?: string) => {
    const next = icon(name);
    if (look !== undefined) {
      next.classList.add(look);
    }
    shown?.replaceWith(next);
    shown = next;
  };
  return (state) => {
    window.clearTimeout(timer);
    button.setAttribute('aria-busy', String(state === 'running'));
    if (state === 'running') {
      if (turnsItself) {
        show(own, 'turns');
      } else {
        show('loading');
      }
    } else if (state === 'done') {
      show('check');
      timer = window.setTimeout(() => show(own), ANSWER_MS.done);
    } else {
      show(own);
    }
  };
}
